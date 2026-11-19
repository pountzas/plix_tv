//! Copy bundled Android TV OTA artifacts into the media-server updates folder.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SyncOutcome {
    /// Bundled update was copied into `updates/android-tv/`.
    Installed,
    /// Destination already has the same or a newer `versionCode`.
    SkippedNewerPresent,
    /// No bundled manifest or APK to install (dev builds or missing resources).
    SkippedNoBundle,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TvManifest {
    version_code: u64,
    file_name: String,
}

fn read_version_code(manifest_path: &Path) -> Option<u64> {
    let raw = fs::read_to_string(manifest_path).ok()?;
    let manifest: TvManifest = serde_json::from_str(&raw).ok()?;
    Some(manifest.version_code)
}

pub fn updates_android_tv_dir(updates_root: &Path) -> PathBuf {
    updates_root.join("android-tv")
}

pub fn sync_bundled_android_tv(
    bundled_app_dir: &Path,
    updates_root: &Path,
) -> Result<SyncOutcome, std::io::Error> {
    let bundled_manifest = bundled_app_dir.join("manifest.json");
    if !bundled_manifest.is_file() {
        return Ok(SyncOutcome::SkippedNoBundle);
    }

    let bundled: TvManifest = serde_json::from_str(&fs::read_to_string(&bundled_manifest)?)
        .map_err(|err| std::io::Error::new(std::io::ErrorKind::InvalidData, err))?;
    let bundled_apk = bundled_app_dir.join(&bundled.file_name);
    if !bundled_apk.is_file() {
        return Ok(SyncOutcome::SkippedNoBundle);
    }

    let dest_dir = updates_android_tv_dir(updates_root);
    fs::create_dir_all(&dest_dir)?;

    let dest_manifest = dest_dir.join("manifest.json");
    if dest_manifest.is_file() {
        if let Some(existing) = read_version_code(&dest_manifest) {
            if existing >= bundled.version_code {
                return Ok(SyncOutcome::SkippedNewerPresent);
            }
        }
    }

    fs::copy(&bundled_manifest, dest_dir.join("manifest.json"))?;
    fs::copy(&bundled_apk, dest_dir.join(&bundled.file_name))?;
    Ok(SyncOutcome::Installed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("plix-tv-sync-{label}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    fn write_bundle(dir: &Path, version_code: u64, apk_body: &[u8]) {
        fs::create_dir_all(dir).expect("bundle dir");
        fs::write(dir.join("plix-tv.apk"), apk_body).expect("apk");
        let manifest = format!(
            r#"{{
  "versionName": "1.0.0",
  "versionCode": {version_code},
  "sha256": "abc",
  "size": {},
  "fileName": "plix-tv.apk",
  "minSdk": 23
}}"#,
            apk_body.len()
        );
        fs::write(dir.join("manifest.json"), manifest).expect("manifest");
    }

    #[test]
    fn sync_installs_when_destination_is_empty() {
        let root = temp_root("empty");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        write_bundle(&bundled, 100, b"v100");

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::Installed);
        assert!(updates_android_tv_dir(&updates).join("plix-tv.apk").is_file());
        assert_eq!(read_version_code(&updates_android_tv_dir(&updates).join("manifest.json")), Some(100));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn sync_skips_when_destination_is_newer() {
        let root = temp_root("newer");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        write_bundle(&bundled, 100, b"v100");
        write_bundle(&updates_android_tv_dir(&updates), 200, b"v200");

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::SkippedNewerPresent);
        assert_eq!(
            fs::read(updates_android_tv_dir(&updates).join("plix-tv.apk")).unwrap(),
            b"v200".to_vec()
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn sync_replaces_when_bundled_is_newer() {
        let root = temp_root("upgrade");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        write_bundle(&bundled, 300, b"v300");
        write_bundle(&updates_android_tv_dir(&updates), 200, b"v200");

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::Installed);
        assert_eq!(
            fs::read(updates_android_tv_dir(&updates).join("plix-tv.apk")).unwrap(),
            b"v300".to_vec()
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn sync_skips_when_bundle_is_missing() {
        let root = temp_root("missing");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        fs::create_dir_all(&bundled).expect("bundle dir");

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::SkippedNoBundle);
        let _ = fs::remove_dir_all(&root);
    }
}