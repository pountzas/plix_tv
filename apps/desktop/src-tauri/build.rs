fn main() {
    let target = std::env::var("TARGET").expect("TARGET is set by cargo");
    println!("cargo:rustc-env=PLIX_TARGET_TRIPLE={target}");
    tauri_build::build();
}
