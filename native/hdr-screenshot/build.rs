//! Gives each helper the app's icon and a readable name: Windows shows both in its privacy settings
//! and Task Manager.

use std::{env, fs, path::PathBuf};

const ICON: &str = "../../app/build/icon.ico";
const HELPERS: [(&str, &str); 2] = [
    ("aw-next-clip", "Achievement Watcher Next - Video clips"),
    ("aw-next-hdr-screenshot", "Achievement Watcher Next - Screenshots"),
];

fn resource(name: &str, description: &str, icon: &str) -> String {
    let version = env!("CARGO_PKG_VERSION");
    let numbers = version.replace('.', ",");
    format!(
        r#"#pragma code_page(65001)
1 ICON "{icon}"
1 VERSIONINFO
FILEVERSION {numbers},0
PRODUCTVERSION {numbers},0
FILEOS 0x40004
FILETYPE 0x1
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904B0"
    BEGIN
      VALUE "FileDescription", "{description}"
      VALUE "FileVersion", "{version}"
      VALUE "InternalName", "{name}"
      VALUE "OriginalFilename", "{name}.exe"
      VALUE "ProductName", "Achievement Watcher Next"
      VALUE "ProductVersion", "{version}"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x0409, 1200
  END
END
"#
    )
}

fn main() {
    println!("cargo::rerun-if-changed=build.rs");
    println!("cargo::rerun-if-changed={ICON}");
    let root = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let icon = root.join(ICON).to_str().expect("a UTF-8 path").replace('\\', "/");
    for (name, description) in HELPERS {
        let file = PathBuf::from(env::var("OUT_DIR").unwrap()).join(format!("{name}.rc"));
        fs::write(&file, resource(name, description, &icon)).expect("write the resource script");
        embed_resource::compile_for(&file, [name], embed_resource::NONE).manifest_required().expect("compile the resources");
    }
}
