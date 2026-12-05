use std::io::{Read, Write};
#[cfg(unix)]
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::sync::Arc;

#[cfg(test)]
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

#[cfg(unix)]
use std::os::unix::net::UnixStream;
#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows_sys::Win32::System::Pipes::PeekNamedPipe;

use crate::player::{MediaPlayer, PlayerError};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const IPC_CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

type LineHandler = Arc<dyn Fn(&str) + Send + Sync>;

fn noop_line_handler() -> LineHandler {
    Arc::new(|_| ())
}

/// mpv command-line flags used when spawning the sidecar (unit-tested separately from process IO).
pub(crate) fn mpv_process_args(ipc_path: &str, embed_wid: Option<isize>) -> Vec<String> {
    let mut args = vec![
        "--no-config".into(),
        "--idle=yes".into(),
        "--keep-open=yes".into(),
        "--no-terminal".into(),
        format!("--input-ipc-server={ipc_path}"),
    ];
    if let Some(wid) = embed_wid {
        args.push(format!("--wid={wid}"));
    }
    args
}

/// How to start the mpv process. Tests inject a stand-in executable.
#[derive(Debug, Clone)]
pub(crate) struct MpvLaunch {
    program: PathBuf,
    leading_args: Vec<std::ffi::OsString>,
}

impl MpvLaunch {
    pub(crate) fn binary(program: impl Into<PathBuf>) -> Self {
        Self {
            program: program.into(),
            leading_args: Vec::new(),
        }
    }

    #[cfg(test)]
    pub(crate) fn with_leading_args(
        program: impl Into<PathBuf>,
        leading_args: Vec<std::ffi::OsString>,
    ) -> Self {
        Self {
            program: program.into(),
            leading_args,
        }
    }
}

struct RunningProcess {
    child: Child,
    exited: bool,
}

struct IpcClient {
    write: Box<dyn Write + Send>,
    stop_drain: Arc<AtomicBool>,
}

impl IpcClient {
    fn send_line(&mut self, line: &str) -> std::io::Result<()> {
        self.write.write_all(line.as_bytes())?;
        self.write.flush()
    }
}

impl Drop for IpcClient {
    fn drop(&mut self) {
        self.stop_drain.store(true, Ordering::Relaxed);
    }
}

pub(crate) struct MpvPlayer {
    launch: MpvLaunch,
    ipc_path: String,
    embed_wid: Option<isize>,
    child: Option<RunningProcess>,
    ipc: Option<IpcClient>,
    line_handler: LineHandler,
}

impl MpvPlayer {
    pub(crate) fn new(launch: MpvLaunch) -> Self {
        Self::with_ipc_path(launch, default_ipc_path())
    }

    pub(crate) fn with_ipc_path(launch: MpvLaunch, ipc_path: impl Into<String>) -> Self {
        Self {
            launch,
            ipc_path: ipc_path.into(),
            embed_wid: None,
            child: None,
            ipc: None,
            line_handler: noop_line_handler(),
        }
    }

    pub(crate) fn set_line_handler(&mut self, handler: impl Fn(&str) + Send + Sync + 'static) {
        self.line_handler = Arc::new(handler);
    }

    pub(crate) fn set_embed_wid(&mut self, wid: Option<isize>) {
        self.embed_wid = wid;
    }

    #[cfg(test)]
    pub(crate) fn program(&self) -> &Path {
        &self.launch.program
    }

    pub(crate) fn shutdown(&mut self) {
        self.ipc = None;
        let Some(mut running) = self.child.take() else {
            return;
        };
        if !running.exited {
            let _ = running.child.kill();
            let _ = running.child.wait();
        }
    }

    fn is_running(&mut self) -> Result<bool, PlayerError> {
        let Some(running) = self.child.as_mut() else {
            return Ok(false);
        };
        if running.exited {
            return Ok(false);
        }
        match running.child.try_wait() {
            Ok(None) => Ok(true),
            Ok(Some(_)) => {
                running.exited = true;
                Ok(false)
            }
            Err(err) => Err(PlayerError::Message(format!(
                "mpv process status failed: {err}"
            ))),
        }
    }

    fn require_running(&mut self) -> Result<(), PlayerError> {
        if self.is_running()? {
            Ok(())
        } else if self.child.is_some() {
            Err(PlayerError::Message("mpv process exited".into()))
        } else {
            Err(PlayerError::Message("mpv process is not running".into()))
        }
    }

    fn spawn_and_connect(&mut self) -> Result<(), PlayerError> {
        self.shutdown();
        let mut command = Command::new(&self.launch.program);
        command.args(&self.launch.leading_args);
        for arg in mpv_process_args(&self.ipc_path, self.embed_wid) {
            command.arg(arg);
        }
        command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let child = command
            .spawn()
            .map_err(|err| PlayerError::Message(format!("mpv process failed to start: {err}")))?;
        self.child = Some(RunningProcess {
            child,
            exited: false,
        });
        let deadline = Instant::now() + IPC_CONNECT_TIMEOUT;
        let result = loop {
            match connect_ipc(&self.ipc_path, Arc::clone(&self.line_handler)) {
                Ok(ipc) => break Ok(ipc),
                Err(err) => {
                    if !self.is_running()? {
                        break Err(PlayerError::Message(
                            "mpv process exited before ipc was ready".into(),
                        ));
                    }
                    if Instant::now() >= deadline {
                        break Err(PlayerError::Message(format!(
                            "mpv ipc connect failed: {err}"
                        )));
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
            }
        };
        match result {
            Ok(ipc) => {
                self.ipc = Some(ipc);
                self.begin_observing()?;
                Ok(())
            }
            Err(err) => {
                self.shutdown();
                Err(err)
            }
        }
    }

    fn send(&mut self, command: serde_json::Value) -> Result<(), PlayerError> {
        let line = serde_json::to_string(&serde_json::json!({ "command": command }))
            .map_err(|err| PlayerError::Message(format!("mpv ipc encode failed: {err}")))?;
        let ipc = self
            .ipc
            .as_mut()
            .ok_or_else(|| PlayerError::Message("mpv ipc is not connected".into()))?;
        ipc.send_line(&format!("{line}\n"))
            .map_err(|err| PlayerError::Message(format!("mpv ipc write failed: {err}")))
    }
}

impl Drop for MpvPlayer {
    fn drop(&mut self) {
        self.shutdown();
    }
}

impl MediaPlayer for MpvPlayer {
    fn load_with_start(&mut self, url: &str, start_ms: Option<u64>) -> Result<(), PlayerError> {
        if !self.is_running()? {
            self.spawn_and_connect()?;
        }
        match start_ms {
            Some(ms) if ms > 0 => {
                let seconds = ms as f64 / 1000.0;
                self.send(serde_json::json!([
                    "set_property",
                    "start",
                    format!("{seconds}")
                ]))?;
            }
            _ => {
                self.send(serde_json::json!(["set_property", "start", "none"]))?;
            }
        }
        self.send(serde_json::json!(["loadfile", url, "replace"]))
    }

    fn pause(&mut self) -> Result<(), PlayerError> {
        self.require_running()?;
        self.send(serde_json::json!(["set_property", "pause", true]))
    }

    fn resume(&mut self) -> Result<(), PlayerError> {
        self.require_running()?;
        self.send(serde_json::json!(["set_property", "pause", false]))
    }

    fn seek_ms(&mut self, position_ms: u64) -> Result<(), PlayerError> {
        self.require_running()?;
        let seconds = position_ms as f64 / 1000.0;
        self.send(serde_json::json!(["seek", seconds, "absolute"]))
    }
}

impl MpvPlayer {
    fn begin_observing(&mut self) -> Result<(), PlayerError> {
        for command in crate::player_mpv_ipc::observe_property_commands() {
            self.send(command)?;
        }
        Ok(())
    }

    pub(crate) fn set_audio_track(&mut self, id: i64) -> Result<(), PlayerError> {
        self.require_running()?;
        self.send(serde_json::json!(["set_property", "aid", id]))
    }

    pub(crate) fn set_subtitle_track(&mut self, id: Option<i64>) -> Result<(), PlayerError> {
        self.require_running()?;
        match id {
            Some(id) => self.send(serde_json::json!(["set_property", "sid", id])),
            None => self.send(serde_json::json!(["set_property", "sid", "no"])),
        }
    }

    pub(crate) fn stop_playback(&mut self) -> Result<(), PlayerError> {
        if !self.is_running()? {
            self.embed_wid = None;
            self.shutdown();
            return Ok(());
        }
        let result = self.send(serde_json::json!(["stop"]));
        self.shutdown();
        self.embed_wid = None;
        result
    }
}

fn connect_ipc(path: &str, on_line: LineHandler) -> std::io::Result<IpcClient> {
    let stop_drain = Arc::new(AtomicBool::new(false));
    #[cfg(unix)]
    {
        let stream = UnixStream::connect(path)?;
        let reader = stream.try_clone()?;
        spawn_unix_drain(reader, Arc::clone(&on_line));
        return Ok(IpcClient {
            write: Box::new(stream),
            stop_drain,
        });
    }
    #[cfg(windows)]
    {
        let file = Arc::new(std::sync::Mutex::new(
            std::fs::OpenOptions::new()
                .read(true)
                .write(true)
                .open(path)?,
        ));
        spawn_windows_drain(Arc::clone(&file), Arc::clone(&stop_drain), on_line);
        Ok(IpcClient {
            write: Box::new(LockedFile { file }),
            stop_drain,
        })
    }
}

#[cfg(unix)]
fn spawn_unix_drain<R: Read + Send + 'static>(reader: R, on_line: LineHandler) {
    std::thread::spawn(move || {
        let mut reader = BufReader::new(reader);
        loop {
            let mut line = String::new();
            match reader.read_line(&mut line) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    let trimmed = line.trim_end_matches(['\r', '\n']);
                    if !trimmed.is_empty() {
                        on_line(trimmed);
                    }
                }
            }
        }
    });
}

#[cfg(windows)]
struct LockedFile {
    file: Arc<std::sync::Mutex<std::fs::File>>,
}

#[cfg(windows)]
impl Write for LockedFile {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.file
            .lock()
            .map_err(|err| std::io::Error::other(err.to_string()))?
            .write(buf)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.file
            .lock()
            .map_err(|err| std::io::Error::other(err.to_string()))?
            .flush()
    }
}

#[cfg(windows)]
fn spawn_windows_drain(
    file: Arc<std::sync::Mutex<std::fs::File>>,
    stop: Arc<AtomicBool>,
    on_line: LineHandler,
) {
    std::thread::spawn(move || {
        let mut pending: Vec<u8> = Vec::new();
        while !stop.load(Ordering::Relaxed) {
            let mut guard = match file.lock() {
                Ok(guard) => guard,
                Err(_) => break,
            };
            let mut available = 0u32;
            let ok = unsafe {
                PeekNamedPipe(
                    guard.as_raw_handle() as _,
                    std::ptr::null_mut(),
                    0,
                    std::ptr::null_mut(),
                    &mut available,
                    std::ptr::null_mut(),
                )
            };
            if ok == 0 {
                break;
            }
            if available == 0 {
                drop(guard);
                std::thread::sleep(Duration::from_millis(20));
                continue;
            }
            let mut buf = vec![0u8; available as usize];
            let read = guard.read(&mut buf).unwrap_or(0);
            drop(guard);
            if read == 0 {
                std::thread::sleep(Duration::from_millis(20));
                continue;
            }
            pending.extend_from_slice(&buf[..read]);
            while let Some(pos) = pending.iter().position(|byte| *byte == b'\n') {
                let line = pending.drain(..=pos).collect::<Vec<u8>>();
                let text = String::from_utf8_lossy(&line);
                let trimmed = text.trim_end_matches(['\r', '\n']);
                if !trimmed.is_empty() {
                    on_line(trimmed);
                }
            }
        }
    });
}

fn default_ipc_path() -> String {
    #[cfg(windows)]
    {
        format!(r"\\.\pipe\plix-mpv-{}", std::process::id())
    }
    #[cfg(not(windows))]
    {
        std::env::temp_dir()
            .join(format!("plix-mpv-{}.sock", std::process::id()))
            .to_string_lossy()
            .into_owned()
    }
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;
    #[cfg(unix)]
    use std::io::{BufRead, BufReader, Read};
    #[cfg(unix)]
    use std::os::unix::net::UnixListener;
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicU64, Ordering};
    #[cfg(windows)]
    use std::sync::mpsc::channel;
    use std::sync::{Arc, Condvar, Mutex};
    use std::time::{Duration, Instant};
    #[cfg(windows)]
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_PIPE_CONNECTED, HANDLE, INVALID_HANDLE_VALUE,
    };
    #[cfg(windows)]
    use windows_sys::Win32::Storage::FileSystem::{ReadFile, PIPE_ACCESS_DUPLEX};
    #[cfg(windows)]
    use windows_sys::Win32::System::Pipes::{
        ConnectNamedPipe, CreateNamedPipeW, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS,
        PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES, PIPE_WAIT,
    };

    use serde_json::{json, Value};

    use super::*;

    type CommandLog = Arc<(Mutex<Vec<String>>, Condvar)>;

    struct MpvStub {
        dir: PathBuf,
        launch: MpvLaunch,
        args_file: PathBuf,
    }

    impl MpvStub {
        fn stay() -> Self {
            Self::create(false)
        }

        fn exit_immediately() -> Self {
            Self::create(true)
        }

        fn create(exit_immediately: bool) -> Self {
            static N: AtomicU64 = AtomicU64::new(0);
            let n = N.fetch_add(1, Ordering::Relaxed);
            let dir =
                std::env::temp_dir().join(format!("plix-mpv-stub-{}-{n}", std::process::id()));
            std::fs::create_dir_all(&dir).expect("stub dir");
            let args_file = dir.join("args.txt");
            let script = dir.join(if cfg!(windows) { "stub.ps1" } else { "stub.sh" });
            std::fs::write(&script, stub_script(&args_file, exit_immediately))
                .expect("stub script");
            let launch = shell_launch(&script);
            Self {
                dir,
                launch,
                args_file,
            }
        }
    }

    impl Drop for MpvStub {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    struct FakeIpc {
        commands: CommandLog,
        stop: Arc<std::sync::atomic::AtomicBool>,
    }

    impl FakeIpc {
        fn listen(path: &str) -> std::io::Result<Self> {
            let commands: CommandLog = Arc::new((Mutex::new(Vec::new()), Condvar::new()));
            let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
            start_server(path, Arc::clone(&commands), Arc::clone(&stop))?;
            Ok(Self { commands, stop })
        }

        fn wait_lines(&self, count: usize, timeout: Duration) -> Vec<String> {
            let (lock, cv) = &*self.commands;
            let deadline = Instant::now() + timeout;
            let mut guard = lock.lock().expect("command log");
            while guard.len() < count {
                let now = Instant::now();
                if now >= deadline {
                    break;
                }
                let (next, wait) = cv.wait_timeout(guard, deadline - now).expect("wait");
                guard = next;
                if wait.timed_out() {
                    break;
                }
            }
            guard.clone()
        }
    }

    impl Drop for FakeIpc {
        fn drop(&mut self) {
            self.stop.store(true, std::sync::atomic::Ordering::Relaxed);
        }
    }

    fn ipc_command(line: &str) -> Value {
        let value: Value = serde_json::from_str(line).unwrap_or_else(|err| {
            panic!("mpv ipc line is not json ({err}): {line}");
        });
        value
            .get("command")
            .cloned()
            .unwrap_or_else(|| panic!("mpv ipc line has no command: {line}"))
    }

    fn test_ipc_path(label: &str) -> String {
        static N: AtomicU64 = AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        #[cfg(windows)]
        {
            format!(r"\\.\pipe\plix-mpv-{label}-{}-{n}", std::process::id())
        }
        #[cfg(not(windows))]
        {
            std::env::temp_dir()
                .join(format!("plix-mpv-{label}-{}-{n}.sock", std::process::id()))
                .to_string_lossy()
                .into_owned()
        }
    }

    #[test]
    fn mpv_process_args_include_wid_when_embed_handle_is_set() {
        let wid = 3_735_928_559isize;
        let args = mpv_process_args(r"\\.\pipe\plix-mpv-test", Some(wid));
        assert!(args.contains(&format!("--wid={wid}")));
        assert!(args.contains(&"--idle=yes".to_string()));
    }

    #[test]
    fn mpv_process_args_omit_wid_when_no_embed_handle() {
        let args = mpv_process_args(r"\\.\pipe\plix-mpv-test", None);
        assert!(!args.iter().any(|arg| arg.starts_with("--wid=")));
    }

    #[test]
    fn stop_after_embed_clears_wid_before_next_spawn_omits_wid_flag() {
        let ipc_path = test_ipc_path("embed-stop-clear");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);
        let embed_wid = 0x0001_2345usize as isize;

        player.set_embed_wid(Some(embed_wid));
        player
            .load("http://127.0.0.1:32400/stream/embedded")
            .expect("embedded load");

        player.stop_playback().expect("stop after embed");

        std::fs::remove_file(&stub.args_file).ok();
        player
            .load("http://127.0.0.1:32400/stream/external")
            .expect("load after stop");
        drop(server);

        let args = wait_for_args(&stub.args_file, Duration::from_secs(3));
        assert!(
            !args
                .lines()
                .any(|line| line.trim_start().starts_with("--wid=")),
            "mpv relaunch after stop must not embed: {args}"
        );
    }

    #[test]
    fn stop_playback_sends_stop_over_ipc_and_shuts_down_mpv() {
        let ipc_path = test_ipc_path("stop");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);
        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load");
        player.stop_playback().expect("stop");
        assert!(!player.is_running().expect("status"));
        let lines = server.wait_lines(1, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(
            commands.iter().any(|command| command == &json!(["stop"])),
            "{commands:?}"
        );
    }

    fn has_command(commands: &[Value], command: &Value) -> bool {
        commands.iter().any(|line| line == command)
    }

    #[test]
    fn load_sets_start_before_loadfile() {
        let ipc_path = test_ipc_path("start");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);

        player
            .load_with_start("http://127.0.0.1:32400/stream/abc", None)
            .expect("load from start");
        player
            .load_with_start("http://127.0.0.1:32400/stream/resume", Some(120_000))
            .expect("load with resume");

        let lines = server.wait_lines(4, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(has_command(
            &commands,
            &json!(["set_property", "start", "none"])
        ));
        assert!(has_command(
            &commands,
            &json!(["loadfile", "http://127.0.0.1:32400/stream/abc", "replace"])
        ));
        assert!(has_command(
            &commands,
            &json!(["set_property", "start", "120"])
        ));
        assert!(has_command(
            &commands,
            &json!([
                "loadfile",
                "http://127.0.0.1:32400/stream/resume",
                "replace"
            ])
        ));
    }

    #[test]
    fn load_sends_stream_and_transcode_urls_over_ipc() {
        let ipc_path = test_ipc_path("load");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);

        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load stream");
        player
            .load("http://127.0.0.1:32400/transcode/sess/master.m3u8")
            .expect("load transcode");

        let lines = server.wait_lines(4, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(has_command(
            &commands,
            &json!(["loadfile", "http://127.0.0.1:32400/stream/abc", "replace"])
        ));
        assert!(has_command(
            &commands,
            &json!([
                "loadfile",
                "http://127.0.0.1:32400/transcode/sess/master.m3u8",
                "replace"
            ])
        ));
        let args = wait_for_args(&stub.args_file, Duration::from_secs(3));
        assert!(
            args.contains(&format!("--input-ipc-server={ipc_path}")),
            "mpv launch args: {args}"
        );
        assert!(args.contains("--idle=yes"), "mpv launch args: {args}");
    }

    #[test]
    fn load_registers_mpv_property_observers() {
        let ipc_path = test_ipc_path("observe");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);

        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load");

        let lines = server.wait_lines(8, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(
            commands
                .iter()
                .any(|command| command == &json!(["observe_property", 1, "time-pos"])),
            "{commands:?}"
        );
        assert!(
            commands
                .iter()
                .any(|command| command == &json!(["observe_property", 4, "track-list"])),
            "{commands:?}"
        );
    }

    #[test]
    fn pause_resume_and_seek_send_ipc_commands() {
        let ipc_path = test_ipc_path("controls");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::stay();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);

        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load");
        player.pause().expect("pause");
        player.resume().expect("resume");
        player.seek_ms(1500).expect("seek");

        let lines = server.wait_lines(5, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(has_command(
            &commands,
            &json!(["set_property", "pause", true])
        ));
        assert!(has_command(
            &commands,
            &json!(["set_property", "pause", false])
        ));
        assert!(has_command(&commands, &json!(["seek", 1.5, "absolute"])));
    }

    #[test]
    fn load_returns_error_when_mpv_binary_is_missing() {
        let dir = std::env::temp_dir().join(format!("plix-mpv-missing-{}", std::process::id()));
        let missing = dir.join("missing-mpv");
        let mut player = MpvPlayer::new(MpvLaunch::binary(&missing));
        let err = player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect_err("missing mpv must not panic");
        assert!(
            err.to_string().contains("mpv process failed to start"),
            "{err}"
        );
    }

    #[test]
    fn pause_returns_error_when_mpv_process_has_exited() {
        let ipc_path = test_ipc_path("exited");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::exit_immediately();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);
        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load starts the stand-in");

        let deadline = Instant::now() + Duration::from_secs(3);
        let err = loop {
            match player.pause() {
                Err(err) => break err,
                Ok(()) => {
                    if Instant::now() >= deadline {
                        panic!("pause kept succeeding after the mpv process exited");
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
            }
        };
        assert!(err.to_string().contains("mpv process exited"), "{err}");
        drop(server);
    }

    #[test]
    fn load_returns_quickly_when_mpv_exits_before_ipc_is_ready() {
        let ipc_path = test_ipc_path("no-server");
        let stub = MpvStub::exit_immediately();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);
        let started = Instant::now();
        let err = player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect_err("exited mpv must not report a successful load");
        assert!(
            err.to_string()
                .contains("mpv process exited before ipc was ready"),
            "{err}"
        );
        assert!(
            started.elapsed() < Duration::from_secs(3),
            "waited {:?}",
            started.elapsed()
        );
    }

    #[test]
    fn load_starts_a_new_mpv_after_the_previous_one_exited() {
        let ipc_path = test_ipc_path("respawn");
        let server = FakeIpc::listen(&ipc_path).expect("ipc server");
        let stub = MpvStub::exit_immediately();
        let mut player = MpvPlayer::with_ipc_path(stub.launch.clone(), &ipc_path);
        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("first load");

        let deadline = Instant::now() + Duration::from_secs(3);
        loop {
            match player.pause() {
                Err(err) => {
                    assert!(err.to_string().contains("mpv process exited"), "{err}");
                    break;
                }
                Ok(()) => {
                    if Instant::now() >= deadline {
                        panic!("pause kept succeeding after the mpv process exited");
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
            }
        }

        let already = server.wait_lines(0, Duration::from_millis(0)).len();
        player
            .load("http://127.0.0.1:32400/stream/second")
            .expect("second load");
        let lines = server.wait_lines(already + 2, Duration::from_secs(3));
        let commands: Vec<Value> = lines.iter().map(|line| ipc_command(line)).collect();
        assert!(
            commands.iter().any(|command| {
                command
                    == &json!([
                        "loadfile",
                        "http://127.0.0.1:32400/stream/second",
                        "replace"
                    ])
            }),
            "{commands:?}"
        );
    }

    fn wait_for_args(path: &Path, timeout: Duration) -> String {
        let deadline = Instant::now() + timeout;
        loop {
            if let Ok(text) = std::fs::read_to_string(path) {
                let normalized = text
                    .lines()
                    .map(str::trim)
                    .filter(|line| !line.is_empty())
                    .collect::<Vec<_>>()
                    .join("\n");
                if !normalized.is_empty() {
                    return normalized;
                }
            }
            if Instant::now() >= deadline {
                return std::fs::read_to_string(path).unwrap_or_default();
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn shell_launch(script: &Path) -> MpvLaunch {
        #[cfg(windows)]
        {
            let root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string());
            let powershell =
                PathBuf::from(root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
            MpvLaunch::with_leading_args(
                powershell,
                vec![
                    OsString::from("-NoProfile"),
                    OsString::from("-ExecutionPolicy"),
                    OsString::from("Bypass"),
                    OsString::from("-File"),
                    script.as_os_str().to_os_string(),
                ],
            )
        }
        #[cfg(not(windows))]
        {
            MpvLaunch::with_leading_args("/bin/sh", vec![script.as_os_str().to_os_string()])
        }
    }

    fn stub_script(args_file: &Path, exit_immediately: bool) -> String {
        let args = args_file.display().to_string();
        #[cfg(windows)]
        {
            if exit_immediately {
                return "exit 0\n".to_string();
            }
            format!("Set-Content -LiteralPath '{args}' -Value ($args -join \"`n\")\nStart-Sleep -Seconds 45\n")
        }
        #[cfg(not(windows))]
        {
            if exit_immediately {
                return "exit 0\n".to_string();
            }
            format!("printf '%s\\n' \"$*\" > '{args}'\nexec sleep 45\n")
        }
    }

    fn start_server(
        path: &str,
        commands: CommandLog,
        stop: Arc<std::sync::atomic::AtomicBool>,
    ) -> std::io::Result<()> {
        #[cfg(unix)]
        {
            start_unix_server(path, commands, stop)
        }
        #[cfg(windows)]
        {
            start_windows_server(path, commands, stop)
        }
    }

    #[cfg(unix)]
    fn collect_lines<R: Read>(reader: R, commands: &CommandLog) {
        let mut reader = BufReader::new(reader);
        loop {
            let mut line = String::new();
            match reader.read_line(&mut line) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    let trimmed = line.trim_end_matches(['\r', '\n']).to_string();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let (lock, cv) = &**commands;
                    lock.lock().expect("command log").push(trimmed);
                    cv.notify_all();
                }
            }
        }
    }

    #[cfg(unix)]
    fn start_unix_server(
        path: &str,
        commands: CommandLog,
        stop: Arc<std::sync::atomic::AtomicBool>,
    ) -> std::io::Result<()> {
        let _ = std::fs::remove_file(path);
        let listener = UnixListener::bind(path)?;
        listener.set_nonblocking(true)?;
        std::thread::spawn(move || {
            loop {
                if stop.load(std::sync::atomic::Ordering::Relaxed) {
                    break;
                }
                match listener.accept() {
                    Ok((stream, _)) => {
                        let _ = stream.set_nonblocking(false);
                        let commands = Arc::clone(&commands);
                        std::thread::spawn(move || collect_lines(stream, &commands));
                    }
                    Err(err) if err.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(10));
                    }
                    Err(err) if err.kind() == std::io::ErrorKind::Interrupted => {}
                    Err(_) => break,
                }
            }
            let _ = std::fs::remove_file(path);
        });
        Ok(())
    }

    #[cfg(windows)]
    fn start_windows_server(
        path: &str,
        commands: CommandLog,
        stop: Arc<std::sync::atomic::AtomicBool>,
    ) -> std::io::Result<()> {
        let (ready_tx, ready_rx) = channel();
        let path = path.to_string();
        std::thread::spawn(move || {
            let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
            let mut announced = false;
            loop {
                if stop.load(std::sync::atomic::Ordering::Relaxed) {
                    break;
                }
                let handle = unsafe {
                    CreateNamedPipeW(
                        wide.as_ptr(),
                        PIPE_ACCESS_DUPLEX,
                        PIPE_TYPE_BYTE
                            | PIPE_READMODE_BYTE
                            | PIPE_WAIT
                            | PIPE_REJECT_REMOTE_CLIENTS,
                        PIPE_UNLIMITED_INSTANCES,
                        65_536,
                        65_536,
                        0,
                        std::ptr::null(),
                    )
                };
                if handle == INVALID_HANDLE_VALUE {
                    if !announced {
                        let err =
                            std::io::Error::from_raw_os_error(unsafe { GetLastError() } as i32);
                        let _ = ready_tx.send(Err(err));
                    }
                    return;
                }
                if !announced {
                    announced = true;
                    if ready_tx.send(Ok(())).is_err() {
                        unsafe { CloseHandle(handle) };
                        return;
                    }
                }
                let connected = unsafe { ConnectNamedPipe(handle, std::ptr::null_mut()) };
                if connected == 0 {
                    let err = unsafe { GetLastError() };
                    if err != ERROR_PIPE_CONNECTED {
                        unsafe { CloseHandle(handle) };
                        return;
                    }
                }
                read_pipe_lines(handle, &commands);
                unsafe { CloseHandle(handle) };
            }
        });
        match ready_rx.recv() {
            Ok(result) => result,
            Err(_) => Err(std::io::Error::other("mpv ipc server stopped")),
        }
    }

    #[cfg(windows)]
    fn read_pipe_lines(handle: HANDLE, commands: &CommandLog) {
        let mut pending: Vec<u8> = Vec::new();
        let mut buf = [0u8; 1024];
        loop {
            let mut read = 0u32;
            let ok = unsafe {
                ReadFile(
                    handle,
                    buf.as_mut_ptr().cast(),
                    buf.len() as u32,
                    &mut read,
                    std::ptr::null_mut(),
                )
            };
            if ok == 0 || read == 0 {
                break;
            }
            pending.extend_from_slice(&buf[..read as usize]);
            while let Some(pos) = pending.iter().position(|byte| *byte == b'\n') {
                let line = pending.drain(..=pos).collect::<Vec<u8>>();
                let text = String::from_utf8_lossy(&line);
                let trimmed = text.trim_end_matches(['\r', '\n']).to_string();
                if trimmed.is_empty() {
                    continue;
                }
                let (lock, cv) = &**commands;
                lock.lock().expect("command log").push(trimmed);
                cv.notify_all();
            }
        }
    }
}
