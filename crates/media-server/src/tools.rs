use std::path::{Path, PathBuf};

pub fn bundled_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
}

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
