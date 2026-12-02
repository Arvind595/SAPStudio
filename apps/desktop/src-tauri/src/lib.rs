//! SAPStudio desktop shell.
//!
//! The whole IDE is the web UI in apps/studio. This crate only opens a window
//! and offers three file commands. Paths always come from a native open/save
//! dialog the user answered, so no broad filesystem permission is granted.
//! See apps/studio/src/platform/tauri.ts for the other side.

use std::fs;

/// Read a UTF-8 text file (source code, profile JSON).
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("cannot read {path}: {e}"))
}

/// Write a UTF-8 text file (source code, text exports).
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    fs::write(&path, contents).map_err(|e| format!("cannot write {path}: {e}"))
}

/// Write a binary file (raw .bin images).
#[tauri::command]
fn write_binary_file(path: String, contents: Vec<u8>) -> Result<(), String> {
    fs::write(&path, contents).map_err(|e| format!("cannot write {path}: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_text_file, write_text_file, write_binary_file])
        .run(tauri::generate_context!())
        .expect("error while running SAPStudio");
}
