#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod imports;
mod keys;
mod link;
mod site;

use tauri::{Manager, WebviewWindow, WindowEvent};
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
            .with_state_flags(StateFlags::SIZE | StateFlags::POSITION)
            .with_denylist(&["old-data"])
            .build())
        .invoke_handler(tauri::generate_handler![
            minimize, close, drag, pin, keys::read_key, keys::write_key,
            imports::folder, imports::choose_folder, site::old_data, link::take_link
        ])
        .setup(|app| {
            link::listen(app.handle());
            let window = site::open_main(app.handle())?;
            let view = window.clone();
            window.on_window_event(move |ev| {
                if matches!(ev, WindowEvent::Resized(_) | WindowEvent::Focused(_)) {
                    if let Ok(hidden) = view.is_minimized() {
                        let _ = view.eval(format!("window.dispatchEvent(new CustomEvent('jubeline-hidden',{{detail:{hidden}}}))"));
                    }
                }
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
