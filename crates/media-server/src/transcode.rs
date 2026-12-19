use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use media_core::{HwAccel, PlaybackMode};

#[derive(Debug)]
pub struct FfmpegError {
    pub message: String,
}

impl FfmpegError {
    fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FfmpegSession {
    pub id: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FfmpegStatus {
    Running,
    Exited { code: Option<i32> },
}

pub trait Ffmpeg: Send + Sync {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        input: &Path,
        out_dir: &Path,
        hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError>;
    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError>;
    fn status(&self, session: &FfmpegSession) -> Result<FfmpegStatus, FfmpegError>;
}

pub struct CommandFfmpeg {
    children: Mutex<HashMap<String, Child>>,
}

impl CommandFfmpeg {
    pub fn new() -> Self {
        Self {
            children: Mutex::new(HashMap::new()),
        }
    }
}

impl Ffmpeg for CommandFfmpeg {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        input: &Path,
        out_dir: &Path,
        hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError> {
        let argv = hls_argv(&mode, input, out_dir, hw_accel);
        let program = argv
            .first()
            .ok_or_else(|| FfmpegError::new("empty ffmpeg argv"))?;
        let program = crate::resolve_tool(program, crate::bundled_dir().as_deref());
        let mut command = Command::new(program);
        command.args(&argv[1..]).stdin(std::process::Stdio::null());
        let child = command
            .spawn()
            .map_err(|err| FfmpegError::new(err.to_string()))?;
        let id = child.id().to_string();
        self.children
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg lock poisoned"))?
            .insert(id.clone(), child);
        Ok(FfmpegSession { id })
    }

    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError> {
        let child = self
            .children
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg lock poisoned"))?
            .remove(&session.id);
        if let Some(mut child) = child {
            let _ = child.kill();
            let _ = child.wait();
        }
        Ok(())
    }

    fn status(&self, session: &FfmpegSession) -> Result<FfmpegStatus, FfmpegError> {
        let mut children = self
            .children
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg lock poisoned"))?;
        let child = children
            .get_mut(&session.id)
            .ok_or_else(|| FfmpegError::new("unknown ffmpeg session"))?;
        match child.try_wait() {
            Ok(None) => Ok(FfmpegStatus::Running),
            Ok(Some(exit)) => Ok(FfmpegStatus::Exited { code: exit.code() }),
            Err(err) => Err(FfmpegError::new(err.to_string())),
        }
    }
}

#[derive(Clone, Copy)]
enum PlaylistTiming {
    Immediate,
    Delayed(Duration),
    ExitedBeforePlaylist,
    /// Files are written on the first `status` call, then the session is exited.
    ExitedAfterPlaylist,
    /// Stays running and never writes a playlist.
    Hold,
    /// Session id is not recorded, so `status` fails while the job still exists.
    Untracked,
}

pub struct FakeFfmpeg {
    next_id: Mutex<u64>,
    stopped: Mutex<Vec<String>>,
    modes: Mutex<Vec<PlaybackMode>>,
    statuses: Mutex<HashMap<String, FfmpegStatus>>,
    pending_outputs: Mutex<HashMap<String, PathBuf>>,
    status_checks: AtomicU64,
    timing: PlaylistTiming,
}

impl FakeFfmpeg {
    #[must_use]
    pub fn new() -> Self {
        Self::with_timing(PlaylistTiming::Immediate)
    }

    /// Playlist and first segment appear only after `delay`, so a caller can
    /// observe the master-playlist wait.
    #[must_use]
    pub fn with_playlist_delay(delay: Duration) -> Self {
        Self::with_timing(PlaylistTiming::Delayed(delay))
    }

    /// ffmpeg ends before `master.m3u8` exists.
    #[must_use]
    pub fn exited_before_playlist() -> Self {
        Self::with_timing(PlaylistTiming::ExitedBeforePlaylist)
    }

    /// Writes the playlist and segment, then reports exit code 0.
    /// The files appear on the first status check, which is the gap after a missed read.
    #[must_use]
    pub fn exited_after_playlist() -> Self {
        Self::with_timing(PlaylistTiming::ExitedAfterPlaylist)
    }

    /// Keeps the session running and does not write a playlist.
    #[must_use]
    pub fn running_without_output() -> Self {
        Self::with_timing(PlaylistTiming::Hold)
    }

    /// `status` fails even though playback still has the job.
    #[must_use]
    pub fn unknown_status() -> Self {
        Self::with_timing(PlaylistTiming::Untracked)
    }

    fn with_timing(timing: PlaylistTiming) -> Self {
        Self {
            next_id: Mutex::new(1),
            stopped: Mutex::new(Vec::new()),
            modes: Mutex::new(Vec::new()),
            statuses: Mutex::new(HashMap::new()),
            pending_outputs: Mutex::new(HashMap::new()),
            status_checks: AtomicU64::new(0),
            timing,
        }
    }

    pub fn started_modes(&self) -> Result<Vec<PlaybackMode>, FfmpegError> {
        self.modes
            .lock()
            .map(|modes| modes.clone())
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))
    }

    pub fn status_checks(&self) -> u64 {
        self.status_checks.load(Ordering::Relaxed)
    }

    pub fn stopped_ids(&self) -> Result<Vec<String>, FfmpegError> {
        self.stopped
            .lock()
            .map(|ids| ids.clone())
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))
    }
}

impl Default for FakeFfmpeg {
    fn default() -> Self {
        Self::new()
    }
}

impl Ffmpeg for FakeFfmpeg {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        _input: &Path,
        out_dir: &Path,
        _hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError> {
        self.modes
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .push(mode);
        let run = match self.timing {
            PlaylistTiming::Immediate => {
                write_hls_files(out_dir)?;
                FfmpegStatus::Running
            }
            PlaylistTiming::Delayed(delay) => {
                let out_dir = out_dir.to_path_buf();
                std::thread::spawn(move || {
                    std::thread::sleep(delay);
                    let _ = write_hls_files(&out_dir);
                });
                FfmpegStatus::Running
            }
            PlaylistTiming::ExitedBeforePlaylist => FfmpegStatus::Exited { code: Some(1) },
            PlaylistTiming::ExitedAfterPlaylist => FfmpegStatus::Exited { code: Some(0) },
            PlaylistTiming::Hold | PlaylistTiming::Untracked => FfmpegStatus::Running,
        };
        let mut next = self
            .next_id
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?;
        let id = next.to_string();
        *next += 1;
        drop(next);
        if matches!(self.timing, PlaylistTiming::ExitedAfterPlaylist) {
            self.pending_outputs
                .lock()
                .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
                .insert(id.clone(), out_dir.to_path_buf());
        }
        if !matches!(self.timing, PlaylistTiming::Untracked) {
            self.statuses
                .lock()
                .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
                .insert(id.clone(), run);
        }
        Ok(FfmpegSession { id })
    }

    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError> {
        self.stopped
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .push(session.id.clone());
        self.statuses
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .remove(&session.id);
        Ok(())
    }

    fn status(&self, session: &FfmpegSession) -> Result<FfmpegStatus, FfmpegError> {
        self.status_checks.fetch_add(1, Ordering::Relaxed);
        let pending = self
            .pending_outputs
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .remove(&session.id);
        if let Some(dir) = pending {
            write_hls_files(&dir)?;
        }
        self.statuses
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .get(&session.id)
            .cloned()
            .ok_or_else(|| FfmpegError::new("unknown ffmpeg session"))
    }
}

fn write_hls_files(out_dir: &Path) -> Result<(), FfmpegError> {
    let playlist = out_dir.join("master.m3u8");
    std::fs::write(&playlist, "#EXTM3U\nseg0.ts\n")
        .map_err(|err| FfmpegError::new(format!("write {}: {err}", playlist.display())))?;
    let segment = out_dir.join("seg0.ts");
    std::fs::write(&segment, b"seg")
        .map_err(|err| FfmpegError::new(format!("write {}: {err}", segment.display())))?;
    Ok(())
}

pub fn hls_argv(
    mode: &PlaybackMode,
    input: &Path,
    out_dir: &Path,
    hw_accel: HwAccel,
) -> Vec<String> {
    let playlist: PathBuf = out_dir.join("master.m3u8");
    let mut args = vec![
        "ffmpeg".to_string(),
        "-i".to_string(),
        input.display().to_string(),
    ];
    match mode {
        PlaybackMode::Transcode => {
            args.extend([
                "-c:v".to_string(),
                hw_accel.video_encoder().to_string(),
                "-c:a".to_string(),
                "aac".to_string(),
                "-pix_fmt".to_string(),
                "yuv420p".to_string(),
            ]);
        }
        PlaybackMode::Remux => {
            args.extend(["-c".to_string(), "copy".to_string()]);
        }
        PlaybackMode::DirectPlay | PlaybackMode::Unavailable => {}
    }
    args.extend([
        "-hls_time".to_string(),
        "4".to_string(),
        "-hls_list_size".to_string(),
        "0".to_string(),
        "-hls_playlist_type".to_string(),
        "event".to_string(),
        "-f".to_string(),
        "hls".to_string(),
        playlist.display().to_string(),
    ]);
    args
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use media_core::{HwAccel, PlaybackMode};

    use super::{hls_argv, Ffmpeg};

    #[test]
    fn transcode_argv_uses_libx264_and_aac() {
        let args = hls_argv(
            &PlaybackMode::Transcode,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::None,
        );
        let input = Path::new("media/in.mkv");
        assert!(args
            .windows(2)
            .any(|pair| pair == ["-i", input.to_str().unwrap()]));
        assert!(args.windows(2).any(|pair| pair == ["-c:v", "libx264"]));
        assert!(args.windows(2).any(|pair| pair == ["-c:a", "aac"]));
        assert!(args.windows(2).any(|pair| pair == ["-pix_fmt", "yuv420p"]));
        assert!(args.windows(2).any(|pair| pair == ["-f", "hls"]));
        let playlist = Path::new("out").join("master.m3u8");
        assert_eq!(args.last().map(String::as_str), playlist.to_str());
    }

    #[test]
    fn remux_argv_uses_stream_copy() {
        let args = hls_argv(
            &PlaybackMode::Remux,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::Nvenc,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c", "copy"]));
        assert!(!args.iter().any(|arg| arg == "libx264" || arg == "aac"));
        assert!(!args
            .iter()
            .any(|arg| arg == "h264_nvenc" || arg == "h264_qsv"));
        assert!(!args.iter().any(|arg| arg == "-pix_fmt"));
        let playlist = Path::new("out").join("master.m3u8");
        assert_eq!(args.last().map(String::as_str), playlist.to_str());
    }

    #[test]
    fn transcode_argv_uses_h264_nvenc_when_hw_accel_is_nvenc() {
        let args = hls_argv(
            &PlaybackMode::Transcode,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::Nvenc,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c:v", "h264_nvenc"]));
        assert!(!args.iter().any(|arg| arg == "libx264"));
    }

    #[test]
    fn transcode_argv_uses_h264_qsv_when_hw_accel_is_qsv() {
        let args = hls_argv(
            &PlaybackMode::Transcode,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::Qsv,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c:v", "h264_qsv"]));
        assert!(!args.iter().any(|arg| arg == "libx264"));
    }

    #[test]
    fn direct_play_argv_does_not_add_encoder_flag() {
        let args = hls_argv(
            &PlaybackMode::DirectPlay,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::Nvenc,
        );
        assert!(!args
            .iter()
            .any(|arg| arg == "-c:v" || arg == "h264_nvenc" || arg == "libx264"));
    }

    #[test]
    fn hls_argv_includes_event_playlist_flags() {
        for mode in [PlaybackMode::Transcode, PlaybackMode::Remux] {
            let args = hls_argv(
                &mode,
                Path::new("media/in.mkv"),
                Path::new("out"),
                HwAccel::None,
            );
            assert!(
                args.windows(2).any(|pair| pair == ["-hls_time", "4"]),
                "{mode:?} argv missing -hls_time 4: {args:?}"
            );
            assert!(
                args.windows(2).any(|pair| pair == ["-hls_list_size", "0"]),
                "{mode:?} argv missing -hls_list_size 0: {args:?}"
            );
            assert!(
                args.windows(2)
                    .any(|pair| pair == ["-hls_playlist_type", "event"]),
                "{mode:?} argv missing -hls_playlist_type event: {args:?}"
            );
            let time_at = args.iter().position(|arg| arg == "-hls_time").unwrap();
            let list_at = args.iter().position(|arg| arg == "-hls_list_size").unwrap();
            let type_at = args
                .iter()
                .position(|arg| arg == "-hls_playlist_type")
                .unwrap();
            let format_at = args.iter().position(|arg| arg == "-f").unwrap();
            assert!(
                time_at < list_at && list_at < type_at && type_at < format_at,
                "{mode:?} HLS flags must precede -f hls: {args:?}"
            );
            let playlist = Path::new("out").join("master.m3u8");
            assert_eq!(args.last().map(String::as_str), playlist.to_str());
        }
    }

    #[test]
    fn command_ffmpeg_status_reports_child_exit_code() {
        let ffmpeg = super::CommandFfmpeg::new();
        let child = spawn_exit(3);
        let id = child.id().to_string();
        ffmpeg
            .children
            .lock()
            .expect("ffmpeg lock")
            .insert(id.clone(), child);
        let session = super::FfmpegSession { id };
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(2);
        let status = loop {
            let status = ffmpeg.status(&session).expect("status");
            if status != super::FfmpegStatus::Running || std::time::Instant::now() >= deadline {
                break status;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        };
        assert_eq!(status, super::FfmpegStatus::Exited { code: Some(3) });
    }

    fn spawn_exit(code: i32) -> std::process::Child {
        let code = code.to_string();
        #[cfg(windows)]
        let child = std::process::Command::new("cmd")
            .args(["/C", "exit", &code])
            .spawn();
        #[cfg(not(windows))]
        let child = std::process::Command::new("sh")
            .arg("-c")
            .arg(format!("exit {code}"))
            .spawn();
        child.expect("spawn exit process")
    }
}
