#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod imports;
mod keys;
mod link;
mod shape;
mod shrink;
mod site;
mod taskbar;
mod update;

use tauri::{AppHandle, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_window_state::StateFlags;

/// What the window-state plugin keeps between runs. shrink::before_close saves with the same flags.
pub const KEPT: StateFlags = StateFlags::SIZE.union(StateFlags::POSITION).union(StateFlags::MAXIMIZED);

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
/// whether it is shrunk to the mini player. Later changes arrive through report().
#[tauri::command]
fn window_state(app: AppHandle) -> serde_json::Value {
    let max = app.get_webview_window("main").and_then(|w| w.is_maximized().ok()).unwrap_or(false);
    serde_json::json!({ "maximized": max, "mini": app.state::<shrink::Small>().is_on() })
}

/// Tells the player that its window changed: maximized, or shrunk to the mini player. Only two booleans go
/// into the script.
pub fn report(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let max = main.is_maximized().unwrap_or(false);
        let mini = app.state::<shrink::Small>().is_on();
        let _ = main.eval(format!(
            "window.dispatchEvent(new CustomEvent('jubeline-window',{{detail:{{maximized:{max},mini:{mini}}}}}))"
        ));
    }
}

/// The "always on top" setting. The mini player is always on top, so there it waits until the window grows back.
#[tauri::command]
fn pin(window: WebviewWindow, small: State<'_, shrink::Small>, on: bool) -> tauri::Result<()> {
    if small.keep_pin(on) {
        return Ok(());
    }
    window.set_always_on_top(on)
}

#[tauri::command]
fn drag(window: WebviewWindow) -> tauri::Result<()> {
    window.start_dragging()
}

/// Takes the media keys for the whole system, so they reach the player even when Jubeline is in the background.
/// Not on Windows: there the keys go to the app Windows' media controls show (the Media Session that
/// features/player/hooks/taskbar.ts sets up), so other players still get them when they are the ones playing.
#[cfg(not(windows))]
fn media_keys(app: &AppHandle) {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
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
}

fn main() {
    tauri::Builder::default()
        // Must stay first, so that a second copy hands over its link and exits before anything else runs.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| link::show(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::default()
            .with_state_flags(KEPT)
            .with_denylist(&["old-data"])
            .build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            minimize, close, drag, pin, toggle_maximize, window_state, keys::read_key, keys::write_key,
            imports::folder, imports::choose_folder, site::old_data, link::take_link,
            shrink::shrink, shape::shape, shape::resize_top, taskbar::taskbar,
            update::app_version, update::check_update, update::install_update
        ])
        .manage(shrink::Small::default())
        .manage(update::Pending::default())
        .setup(|app| {
            link::listen(app.handle());
            let window = site::open_main(app.handle())?;
            taskbar::attach(&window);
            let view = window.clone();
            let handle = app.handle().clone();
            window.on_window_event(move |ev| match ev {
                WindowEvent::Resized(_) | WindowEvent::Focused(_) => {
                    // Read by the page's rule for a hidden window (features/player/hooks/away.ts), which acts only
                    // on a change: shrinking and growing send these events again.
                    if let Ok(hidden) = view.is_minimized() {
                        let _ = view.eval(format!("window.dispatchEvent(new CustomEvent('jubeline-hidden',{{detail:{hidden}}}))"));
                    }
                    if view.is_maximized().unwrap_or(false) {
                        shape::reset(&view);
                    }
                    // Also covers Win+Up, snapping and the window-state plugin restoring a maximized window.
                    report(&handle);
                }
                WindowEvent::CloseRequested { .. } => shrink::before_close(&view),
                _ => {}
            });
            #[cfg(not(windows))]
            media_keys(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Could not start Jubeline");
}
