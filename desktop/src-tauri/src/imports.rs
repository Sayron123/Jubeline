use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager, WebviewWindow};

const FAIL: &str = "Cannot access import folder";

fn file(app: &AppHandle) -> Result<PathBuf, &'static str> {
    let dir = app.path().app_config_dir().map_err(|_| FAIL)?;
    fs::create_dir_all(&dir).map_err(|_| FAIL)?;
    Ok(dir.join("import-path"))
}

#[tauri::command]
pub fn folder(app: AppHandle) -> Result<String, &'static str> {
    let path = match fs::read_to_string(file(&app)?) {
        Ok(path) => PathBuf::from(path),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            let dir = app.path().app_data_dir().map_err(|_| FAIL)?.join("imports");
            fs::create_dir_all(&dir).map_err(|_| FAIL)?;
            dir
        }
        Err(_) => return Err(FAIL),
    };
    path.into_os_string().into_string().map_err(|_| FAIL)
}

#[tauri::command]
pub async fn choose_folder(app: AppHandle, window: WebviewWindow) -> Result<String, &'static str> {
    let prev = folder(app.clone())?;
    let chosen = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("Imported models and voices")
        .set_directory(&prev)
        .pick_folder()
        .await;
    let Some(dir) = chosen else {
        return Ok(prev);
    };
    let path = dir.path().to_str().ok_or(FAIL)?;
    fs::write(file(&app)?, path).map_err(|_| FAIL)?;
    Ok(path.to_owned())
}
