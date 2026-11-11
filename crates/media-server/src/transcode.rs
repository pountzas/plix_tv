use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;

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

pub trait Ffmpeg: Send + Sync {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        input: &Path,
        out_dir: &Path,
        hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError>;
    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError>;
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
        let argv = hls_argv(mode, input, out_dir, hw_accel);
        let program = argv.first().ok_or_else(|| FfmpegError::new("empty ffmpeg argv"))?;
        let program = crate::resolve_tool(program, crate::bundled_dir().as_deref());
        let mut command = Command::new(program);
        command
            .args(&argv[1..])
            .stdin(std::process::Stdio::null());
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
}

pub struct FakeFfmpeg {
    next_id: Mutex<u64>,
    stopped: Mutex<Vec<String>>,
    modes: Mutex<Vec<PlaybackMode>>,
}

impl FakeFfmpeg {
    pub fn new() -> Self {
        Self {
            next_id: Mutex::new(1),
            stopped: Mutex::new(Vec::new()),
            modes: Mutex::new(Vec::new()),
        }
    }

    pub fn started_modes(&self) -> Result<Vec<PlaybackMode>, FfmpegError> {
        self.modes
            .lock()
            .map(|modes| modes.clone())
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))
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
        let playlist = out_dir.join("master.m3u8");
        std::fs::write(&playlist, "#EXTM3U\nseg0.ts\n").map_err(|err| {
            FfmpegError::new(format!("write {}: {err}", playlist.display()))
        })?;
        let segment = out_dir.join("seg0.ts");
        std::fs::write(&segment, b"seg").map_err(|err| {
            FfmpegError::new(format!("write {}: {err}", segment.display()))
        })?;
        let mut next = self
            .next_id
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?;
        let id = next.to_string();
        *next += 1;
        Ok(FfmpegSession { id })
    }

    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError> {
        self.stopped
            .lock()
            .map_err(|_| FfmpegError::new("ffmpeg fake lock poisoned"))?
            .push(session.id);
        Ok(())
    }
}

pub fn hls_argv(
    mode: PlaybackMode,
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

    use super::hls_argv;

    #[test]
    fn transcode_argv_uses_libx264_and_aac() {
        let args = hls_argv(
            PlaybackMode::Transcode,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::None,
        );
        let input = Path::new("media/in.mkv");
        assert!(args.windows(2).any(|pair| pair == ["-i", input.to_str().unwrap()]));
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
            PlaybackMode::Remux,
            Path::new("media/in.mkv"),
            Path::new("out"),
            HwAccel::Nvenc,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c", "copy"]));
        assert!(!args.iter().any(|arg| arg == "libx264" || arg == "aac"));
        assert!(!args.iter().any(|arg| arg == "h264_nvenc" || arg == "h264_qsv"));
        assert!(!args.iter().any(|arg| arg == "-pix_fmt"));
        let playlist = Path::new("out").join("master.m3u8");
        assert_eq!(args.last().map(String::as_str), playlist.to_str());
    }

    #[test]
    fn transcode_argv_uses_h264_nvenc_when_hw_accel_is_nvenc() {
        let args = hls_argv(
            PlaybackMode::Transcode,
            Path::new(r"C:\media\in.mkv"),
            Path::new(r"C:\out"),
            HwAccel::Nvenc,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c:v", "h264_nvenc"]));
        assert!(!args.iter().any(|arg| arg == "libx264"));
    }

    #[test]
    fn transcode_argv_uses_h264_qsv_when_hw_accel_is_qsv() {
        let args = hls_argv(
            PlaybackMode::Transcode,
            Path::new(r"C:\media\in.mkv"),
            Path::new(r"C:\out"),
            HwAccel::Qsv,
        );
        assert!(args.windows(2).any(|pair| pair == ["-c:v", "h264_qsv"]));
        assert!(!args.iter().any(|arg| arg == "libx264"));
    }

    #[test]
    fn direct_play_argv_does_not_add_encoder_flag() {
        let args = hls_argv(
            PlaybackMode::DirectPlay,
            Path::new(r"C:\media\in.mkv"),
            Path::new(r"C:\out"),
            HwAccel::Nvenc,
        );
        assert!(!args.iter().any(|arg| arg == "-c:v" || arg == "h264_nvenc" || arg == "libx264"));
    }
}
