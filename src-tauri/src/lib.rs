use base64::{engine::general_purpose, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Emitter, Manager, RunEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_store::StoreExt;

/// Stores a folder path received via dock icon drop before the frontend is ready.
#[derive(Default)]
struct PendingOpen(Mutex<Option<String>>);

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SnapshotEntry {
    pub filename: String,
    pub has_reference: bool,
    pub has_current: bool,
    pub has_difference: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanResult {
    pub snapshots: Vec<SnapshotEntry>,
    pub folder_path: String,
}

#[tauri::command]
fn scan_loki_folder(path: String) -> Result<ScanResult, String> {
    let base = PathBuf::from(&path);
    let reference_dir = base.join("reference");
    let current_dir = base.join("current");
    let difference_dir = base.join("difference");

    if !reference_dir.exists() && !current_dir.exists() {
        return Err("Folder must contain reference/ and/or current/ subfolders".into());
    }

    if !difference_dir.exists() {
        return Err("Folder must contain a difference/ subfolder".into());
    }

    let mut filenames = std::collections::BTreeSet::new();

    // Only collect filenames from the difference/ folder — those are the changed snapshots
    if let Ok(entries) = fs::read_dir(&difference_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                if let Some(ext) = path.extension() {
                    let ext_lower = ext.to_string_lossy().to_lowercase();
                    if matches!(ext_lower.as_str(), "png" | "jpg" | "jpeg" | "webp") {
                        if let Some(name) = path.file_name() {
                            filenames.insert(name.to_string_lossy().to_string());
                        }
                    }
                }
            }
        }
    }

    let snapshots: Vec<SnapshotEntry> = filenames
        .into_iter()
        .map(|filename| {
            let has_reference = reference_dir.join(&filename).exists();
            let has_current = current_dir.join(&filename).exists();

            SnapshotEntry {
                filename,
                has_reference,
                has_current,
                has_difference: true,
            }
        })
        .collect();

    Ok(ScanResult {
        snapshots,
        folder_path: path,
    })
}

#[tauri::command]
fn read_image_as_data_url(path: String) -> Result<String, String> {
    let file_path = Path::new(&path);
    if !file_path.exists() {
        return Err(format!("File not found: {}", path));
    }

    let data = fs::read(file_path).map_err(|e| e.to_string())?;
    let ext = file_path
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();

    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => "application/octet-stream",
    };

    let b64 = general_purpose::STANDARD.encode(&data);
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
fn approve_image(filename: String, source_folder: String, destination: String) -> Result<(), String> {
    let src = PathBuf::from(&source_folder).join("current").join(&filename);
    let dst = PathBuf::from(&destination).join(&filename);

    if !src.exists() {
        return Err(format!("Source file not found: {}", src.display()));
    }

    // Ensure destination directory exists
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    fs::copy(&src, &dst).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn write_approved(filenames: Vec<String>, source_folder: String, destination: String) -> Result<u32, String> {
    let src_dir = PathBuf::from(&source_folder).join("current");
    let dst_dir = PathBuf::from(&destination).join(".loki").join("reference");

    fs::create_dir_all(&dst_dir).map_err(|e| e.to_string())?;

    let mut count: u32 = 0;
    for filename in &filenames {
        let src = src_dir.join(filename);
        let dst = dst_dir.join(filename);
        if src.exists() {
            fs::copy(&src, &dst).map_err(|e| e.to_string())?;
            count += 1;
        }
    }
    Ok(count)
}

#[tauri::command]
async fn get_last_destination(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let store = app
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    let val = store.get("last_destination");
    match val {
        Some(v) => Ok(v.as_str().map(|s| s.to_string())),
        None => Ok(None),
    }
}

#[tauri::command]
async fn set_last_destination(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let store = app
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    store
        .set("last_destination", serde_json::Value::String(path));
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn pick_destination(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let folder = app
        .dialog()
        .file()
        .blocking_pick_folder();

    match folder {
        Some(path) => Ok(Some(path.to_string())),
        None => Ok(None),
    }
}

#[tauri::command]
fn take_pending_open(app: tauri::AppHandle) -> Option<String> {
    app.state::<PendingOpen>().0.lock().unwrap().take()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PendingOpen::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            scan_loki_folder,
            read_image_as_data_url,
            approve_image,
            write_approved,
            get_last_destination,
            set_last_destination,
            pick_destination,
            take_pending_open,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let RunEvent::Opened { urls } = &event {
                if let Some(url) = urls.first() {
                    if let Ok(path) = url.to_file_path() {
                        let path_str = path.to_string_lossy().to_string();
                        // Store for frontend to pick up on init
                        *app.state::<PendingOpen>().0.lock().unwrap() = Some(path_str.clone());
                        // Also emit in case frontend is already running
                        let _ = app.emit("open-folder", path_str);
                    }
                }
            }
        });
}
