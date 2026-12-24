// `println!("cargo:…")` lines are required Cargo build-script instructions, not app stdout.
#![allow(clippy::print_stdout)]
// Cargo injects TARGET and CARGO_MANIFEST_DIR in build scripts; missing vars mean a broken build.
#![allow(clippy::expect_used)]
// Unreadable workspace manifest or missing version must abort the build.
#![allow(clippy::panic)]

fn main() {
    println!("cargo:rerun-if-changed=build.rs");

    let target = std::env::var("TARGET").expect("TARGET is set by cargo");
    println!("cargo:rustc-env=PLIX_TARGET_TRIPLE={target}");

    let manifest_dir =
        std::path::PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let workspace_cargo = manifest_dir.join("../../../Cargo.toml");
    println!("cargo:rerun-if-changed={}", workspace_cargo.display());
    let workspace_text = std::fs::read_to_string(&workspace_cargo).unwrap_or_else(|err| {
        panic!(
            "read workspace Cargo.toml at {}: {err}",
            workspace_cargo.display()
        )
    });
    let version = parse_workspace_package_version(&workspace_text)
        .unwrap_or_else(|| panic!("version missing in {}", workspace_cargo.display()));
    println!("cargo:rustc-env=PLIX_MEDIA_SERVER_VERSION={version}");

    tauri_build::build();
}

fn parse_workspace_package_version(cargo_toml: &str) -> Option<String> {
    let mut in_workspace_package = false;
    for line in cargo_toml.lines() {
        let trimmed = line.trim();
        if trimmed == "[workspace.package]" {
            in_workspace_package = true;
            continue;
        }
        if in_workspace_package {
            if trimmed.starts_with('[') {
                break;
            }
            if let Some(value) = trimmed.strip_prefix("version = ") {
                return Some(value.trim_matches('"').to_string());
            }
        }
    }
    None
}
