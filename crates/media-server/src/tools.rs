use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use media_core::HwAccel;

#[must_use]
pub fn bundled_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
}

#[must_use]
pub fn resolve_tool(name: &str, dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = dir {
        let with_exe = dir.join(format!("{name}.exe"));
        if with_exe.is_file() {
            return with_exe;
        }
        let plain = dir.join(name);
        if plain.is_file() {
            return plain;
        }
    }
    PathBuf::from(name)
}

#[must_use]
pub fn encoders_from_ffmpeg_list(text: &str) -> HashSet<String> {
    text.lines()
        .filter_map(|line| {
            let token = line.split_whitespace().nth(1)?;
            if token == "h264_nvenc" || token == "h264_qsv" {
                Some(token.to_string())
            } else {
                None
            }
        })
        .collect()
}

pub fn server_hw_accel() -> HwAccel {
    let requested = HwAccel::from_client_value(std::env::var("PLIX_HW_ACCEL").ok().as_deref());
    let ffmpeg = resolve_tool("ffmpeg", bundled_dir().as_deref());
    let listed = Command::new(ffmpeg)
        .arg("-encoders")
        .output()
        .ok()
        .filter(|output| output.status.success())
        .map_or_else(String::new, |output| {
            String::from_utf8_lossy(&output.stdout).to_string()
        });
    requested.resolve(&encoders_from_ffmpeg_list(&listed))
}
