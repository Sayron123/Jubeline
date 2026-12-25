use std::{
    sync::{mpsc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};
use tauri_plugin_window_state::AppHandleExt;

/// The newer version the last check found, until it is installed. The page can only say "install that one":
/// the address and the public key come from tauri.conf.json, and the updater refuses a file whose signature
/// does not match that key and that version.
#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

/// Why an update stopped, in the words features/update/updater.ts knows.
fn reason(err: &Error) -> &'static str {
    match err {
        // A manifest that is not JSON is a decode error too, but then the connection works.
        Error::Reqwest(e) if !e.is_decode() => "offline",
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) => "bad",
        Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion => "bad",
        _ => "failed",
    }
}

/// Builds without the public key can check no signature, so they never look for updates.
fn has_key(app: &AppHandle) -> bool {
    let key = app.config().plugins.0.get("updater").and_then(|conf| conf["pubkey"].as_str());
    key.is_some_and(|key| !key.is_empty())
}

#[tauri::command]
pub fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

/// Asks the fixed address for a newer version and remembers it. Returns its number and what is new, or null when
/// there is none.
#[tauri::command]
pub async fn check_update(app: AppHandle, pending: State<'_, Pending>) -> Result<Option<serde_json::Value>, &'static str> {
    if !has_key(&app) {
        return Err("off");
    }
    let handle = app.clone();
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(20)) // the check only
        .configure_client(|client| client.connect_timeout(Duration::from_secs(10)).read_timeout(Duration::from_secs(30)))
        // On Windows the updater ends the app without the usual exit events, so the window is saved here.
        .on_before_exit(move || {
            save_window(&handle);
            handle.cleanup_before_exit();
        })
        .build()
        .map_err(|e| reason(&e))?;
    let found = updater.check().await.map_err(|e| reason(&e))?;
    let offer = found.as_ref().map(|update| serde_json::json!({ "version": update.version, "notes": update.body }));
    *pending.0.lock().map_err(|_| "failed")? = found;
    Ok(offer)
}

/// Downloads the version check_update found, checks its signature, installs it and starts it. Runs only after
/// a press on Update. On success it does not return: Windows closes the app for the installer, macOS restarts it.
#[tauri::command]
pub async fn install_update(app: AppHandle, pending: State<'_, Pending>) -> Result<(), &'static str> {
    // Taken out while it runs, so a second call can't start a second installer.
    let update = pending.0.lock().map_err(|_| "failed")?.take().ok_or("failed")?;
    let err = match download(&app, &update).await {
        Ok(file) => match update.install(file) {
            Ok(()) => {
                save_window(&app);
                app.restart();
            }
            Err(e) => reason(&e),
        },
        // Here a decode error is a connection that broke halfway.
        Err(Error::Reqwest(_)) => "offline",
        Err(e) => reason(&e),
    };
    if let Ok(mut slot) = pending.0.lock() {
        slot.get_or_insert(update);
    }
    // on_before_exit has hidden the window by the time the installer fails to start.
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        crate::report(&app);
    }
    Err(err)
}

/// Downloads the file into memory and tells the page about each new percent. Only a number goes into the script.
async fn download(app: &AppHandle, update: &Update) -> tauri_plugin_updater::Result<Vec<u8>> {
    let (mut got, mut last) = (0u64, 0u64);
    let tell = |chunk: usize, total: Option<u64>| {
        got += chunk as u64;
        let percent = total.filter(|all| *all > 0).map_or(0, |all| (got * 100 / all).min(100));
        if percent != last {
            last = percent;
            if let Some(view) = app.get_webview_window("main") {
                let _ = view.eval(format!("window.dispatchEvent(new CustomEvent('jubeline-update',{{detail:{percent}}}))"));
            }
        }
    };
    update.download(tell, || {}).await
}

/// Saves the window for the next start, as closing it does. On the main thread, because the window-state plugin
/// holds a lock there that a call from another thread would wait on forever.
fn save_window(app: &AppHandle) {
    let (tx, rx) = mpsc::channel();
    let handle = app.clone();
    let asked = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window("main") {
            crate::shrink::before_close(&window);
        }
        let _ = handle.save_window_state(crate::KEPT);
        let _ = tx.send(());
    });
    if asked.is_ok() {
        let _ = rx.recv_timeout(Duration::from_secs(5));
    }
}
