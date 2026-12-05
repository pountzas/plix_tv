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

fn read_manifest(path: &Path) -> Option<TvManifest> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}

fn remove_temp_file(path: &Path) {
    let _ = fs::remove_file(path);
}

fn install_atomic(
    bundled_apk: &Path,
    bundled_manifest: &Path,
    dest_dir: &Path,
    file_name: &str,
) -> Result<(), std::io::Error> {
    let dest_manifest = dest_dir.join("manifest.json");
    let dest_apk = dest_dir.join(file_name);
    let apk_tmp = dest_dir.join(format!("{file_name}.tmp"));
    if let Err(err) = fs::copy(bundled_apk, &apk_tmp) {
        remove_temp_file(&apk_tmp);
        return Err(err);
    }
    if let Err(err) = fs::rename(&apk_tmp, &dest_apk) {
        remove_temp_file(&apk_tmp);
        return Err(err);
    }

    let manifest_tmp = dest_dir.join("manifest.json.tmp");
    if let Err(err) = fs::copy(bundled_manifest, &manifest_tmp) {
        remove_temp_file(&manifest_tmp);
        return Err(err);
    }
    if let Err(err) = fs::rename(&manifest_tmp, &dest_manifest) {
        remove_temp_file(&manifest_tmp);
        return Err(err);
    }
    Ok(())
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
    if let Some(existing) = read_manifest(&dest_manifest) {
        let existing_apk_present = dest_dir.join(&existing.file_name).is_file();
        if existing_apk_present && existing.version_code >= bundled.version_code {
            return Ok(SyncOutcome::SkippedNewerPresent);
        }
    }

    install_atomic(
        &bundled_apk,
        &bundled_manifest,
        &dest_dir,
        &bundled.file_name,
    )?;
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
        assert!(updates_android_tv_dir(&updates)
            .join("plix-tv.apk")
            .is_file());
        let manifest_path = updates_android_tv_dir(&updates).join("manifest.json");
        assert_eq!(
            read_manifest(&manifest_path).map(|manifest| manifest.version_code),
            Some(100)
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn sync_skips_when_destination_has_same_version() {
        let root = temp_root("same");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        write_bundle(&bundled, 200, b"bundled");
        write_bundle(&updates_android_tv_dir(&updates), 200, b"existing");

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::SkippedNewerPresent);
        assert_eq!(
            fs::read(updates_android_tv_dir(&updates).join("plix-tv.apk")).unwrap(),
            b"existing".to_vec()
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn sync_reinstalls_when_destination_apk_is_missing() {
        let root = temp_root("orphan-manifest");
        let bundled = root.join("bundled");
        let updates = root.join("updates");
        write_bundle(&bundled, 100, b"v100");
        let dest = updates_android_tv_dir(&updates);
        write_bundle(&dest, 300, b"v300");
        fs::remove_file(dest.join("plix-tv.apk")).unwrap();

        let outcome = sync_bundled_android_tv(&bundled, &updates).expect("sync");
        assert_eq!(outcome, SyncOutcome::Installed);
        assert_eq!(
            fs::read(dest.join("plix-tv.apk")).unwrap(),
            b"v100".to_vec()
        );
        assert_eq!(
            read_manifest(&dest.join("manifest.json")).map(|manifest| manifest.version_code),
            Some(100)
        );
        assert!(!dest.join("plix-tv.apk.tmp").exists());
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
    fn install_atomic_removes_apk_tmp_when_apk_rename_fails() {
        let root = temp_root("apk-rename-fail");
        let bundled = root.join("bundled");
        let dest = root.join("dest");
        write_bundle(&bundled, 100, b"v100");
        fs::create_dir_all(&dest).expect("dest dir");
        fs::create_dir_all(dest.join("plix-tv.apk")).expect("block rename target");

        let err = install_atomic(
            &bundled.join("plix-tv.apk"),
            &bundled.join("manifest.json"),
            &dest,
            "plix-tv.apk",
        )
        .expect_err("rename onto a directory should fail");

        assert_ne!(err.kind(), std::io::ErrorKind::NotFound);
        assert!(!dest.join("plix-tv.apk.tmp").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_atomic_removes_apk_tmp_when_apk_copy_fails() {
        let root = temp_root("apk-copy-fail");
        let bundled = root.join("bundled");
        let dest = root.join("dest");
        write_bundle(&bundled, 100, b"v100");
        fs::create_dir_all(&dest).expect("dest dir");

        let err = install_atomic(
            &bundled.join("missing.apk"),
            &bundled.join("manifest.json"),
            &dest,
            "plix-tv.apk",
        )
        .expect_err("copy from a missing source should fail");

        assert_eq!(err.kind(), std::io::ErrorKind::NotFound);
        assert!(!dest.join("plix-tv.apk.tmp").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_atomic_removes_manifest_tmp_when_manifest_copy_fails() {
        let root = temp_root("manifest-copy-fail");
        let bundled = root.join("bundled");
        let dest = root.join("dest");
        write_bundle(&bundled, 100, b"v100");
        fs::create_dir_all(&dest).expect("dest dir");

        let err = install_atomic(
            &bundled.join("plix-tv.apk"),
            &bundled.join("missing-manifest.json"),
            &dest,
            "plix-tv.apk",
        )
        .expect_err("manifest copy should fail");

        assert_eq!(err.kind(), std::io::ErrorKind::NotFound);
        assert!(dest.join("plix-tv.apk").is_file());
        assert!(!dest.join("manifest.json.tmp").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_atomic_removes_manifest_tmp_when_manifest_rename_fails() {
        let root = temp_root("manifest-rename-fail");
        let bundled = root.join("bundled");
        let dest = root.join("dest");
        write_bundle(&bundled, 100, b"v100");
        fs::create_dir_all(&dest).expect("dest dir");
        fs::create_dir_all(dest.join("manifest.json")).expect("block manifest rename");

        let err = install_atomic(
            &bundled.join("plix-tv.apk"),
            &bundled.join("manifest.json"),
            &dest,
            "plix-tv.apk",
        )
        .expect_err("manifest rename should fail");

        assert_ne!(err.kind(), std::io::ErrorKind::NotFound);
        assert!(dest.join("plix-tv.apk").is_file());
        assert!(!dest.join("manifest.json.tmp").exists());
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
