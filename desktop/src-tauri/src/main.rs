#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod imports;
mod keys;
mod link;
mod mini;
mod shape;
mod site;

use tauri::{AppHandle, Manager, WebviewWindow, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::StateFlags;

#[tauri::command]
fn minimize(window: WebviewWindow) -> tauri::Result<()> {
    window.minimize()
}

#[tauri::command]
fn close(window: WebviewWindow) -> tauri::Result<()> {
    window.close()
}

#[tauri::command]
fn toggle_maximize(window: WebviewWindow) -> tauri::Result<()> {
    if window.is_maximized()? {
        window.unmaximize()
    } else {
        window.maximize()
    }
}

/// What features/dev/window.ts asks for when it starts listening: whether the player is maximized and
/// whether the mini player is open. Later changes arrive through report().
#[tauri::command]
fn window_state(app: AppHandle) -> serde_json::Value {
    let max = app.get_webview_window("main").and_then(|w| w.is_maximized().ok()).unwrap_or(false);
    serde_json::json!({ "maximized": max, "mini": app.get_webview_window(mini::LABEL).is_some() })
}

/// Tells the player that its window or the mini player changed. Only two booleans go into the script.
pub fn report(app: &AppHandle, mini: bool) {
    if let Some(main) = app.get_webview_window("main") {
        let max = main.is_maximized().unwrap_or(false);
        let _ = main.eval(format!(
            "window.dispatchEvent(new CustomEvent('jubeline-window',{{detail:{{maximized:{max},mini:{mini}}}}}))"
        ));
    }
}

#[tauri::command]
fn pin(window: WebviewWindow, on: bool) -> tauri::Result<()> {
    window.set_always_on_top(on)
}

#[tauri::command]
fn drag(window: WebviewWindow) -> tauri::Result<()> {
    window.start_dragging()
}

fn main() {
    tauri::Builder::default()
        // Must stay first, so that a second copy hands over its link and exits before anything else runs.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| link::show(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::default()
            .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
            .with_denylist(&["old-data"])
            .build())
        .invoke_handler(tauri::generate_handler![
            minimize, close, drag, pin, toggle_maximize, window_state, keys::read_key, keys::write_key,
            imports::folder, imports::choose_folder, site::old_data, link::take_link,
            mini::open_mini, mini::close_mini, mini::show_main, shape::shape, shape::resize_top
        ])
        .setup(|app| {
            link::listen(app.handle());
            let window = site::open_main(app.handle())?;
            let view = window.clone();
            let handle = app.handle().clone();
            window.on_window_event(move |ev| match ev {
                WindowEvent::Resized(_) | WindowEvent::Focused(_) => {
                    if let Ok(hidden) = view.is_minimized() {
                        let _ = view.eval(format!("window.dispatchEvent(new CustomEvent('jubeline-hidden',{{detail:{hidden}}}))"));
                    }
                    if view.is_maximized().unwrap_or(false) {
                        shape::reset(&view);
                    }
                    // Also covers Win+Up, snapping and the window-state plugin restoring a maximized window.
                    report(&handle, handle.get_webview_window(mini::LABEL).is_some());
                }
                // The mini player only mirrors this window, so it goes too, and the app ends with no window left.
                WindowEvent::Destroyed => {
                    if let Some(mini) = handle.get_webview_window(mini::LABEL) {
                        let _ = mini.close();
                    }
                }
                _ => {}
            });
            for (key, action) in [
                ("MediaPlayPause", "play"),
                ("MediaTrackNext", "next"),
                ("MediaTrackPrevious", "prev"),
            ] {
                let res = app.global_shortcut().on_shortcut(key, move |app, _, ev| {
                    if ev.state == ShortcutState::Pressed {
                        if let Some(view) = app.get_webview_window("main") {
                            let _ = view.eval(format!("window.dispatchEvent(new CustomEvent('jubeline-media',{{detail:'{action}'}}))"));
                        }
                    }
                });
                if res.is_err() {
                    eprintln!("Media shortcut unavailable: {key}");
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Could not start Jubeline");
}
