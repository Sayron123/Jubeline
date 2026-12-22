use tauri::{AppHandle, LogicalPosition, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::{link, shape, site};

/// The mini player's window label. capabilities in tauri.conf.json give it only the mini-controls permission.
pub const LABEL: &str = "mini";
const WIDTH: f64 = 330.0;
/// Includes the 48px see-through strip that Puff pops out into on Windows (shape.rs, --lift in styles/player.css).
const HEIGHT: f64 = 488.0;
const MIN_WIDTH: f64 = 280.0;
const MIN_HEIGHT: f64 = 428.0;
const FAIL: &str = "Could not open the mini player";

/// Opens the always-on-top mini player, or brings the open one to the front.
///
/// The YouTube player stays in the main window: spa/mini.tsx only shows its state and sends it commands
/// over a BroadcastChannel. Async because building a window inside a synchronous command can deadlock
/// on Windows.
#[tauri::command]
pub async fn open_mini(app: AppHandle) -> Result<(), &'static str> {
    if focus(&app) {
        return Ok(());
    }
    let mut builder = shape::see_through(site::guard(WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("mini.html".into()))))
        .title("Jubeline mini player")
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .use_https_scheme(true)
        .decorations(false)
        .always_on_top(true)
        .maximizable(false)
        // Not owned by the main window, which on Windows would hide it whenever the player is minimized.
        // Off the taskbar, so the app shows one button there.
        .skip_taskbar(true);
    if let Some((x, y)) = corner(&app) {
        builder = builder.position(x, y);
    }
    let window = match builder.build() {
        Ok(window) => window,
        // Two quick clicks: the first call made it while this one was waiting.
        Err(_) => return if focus(&app) { Ok(()) } else { Err(FAIL) },
    };
    site::at_least(&window, MIN_WIDTH, MIN_HEIGHT);
    let handle = app.clone();
    window.on_window_event(move |ev| {
        if matches!(ev, WindowEvent::Destroyed) {
            crate::report(&handle, false);
        }
    });
    crate::report(&app, true);
    Ok(())
}

/// Closes the mini player, if it is open.
#[tauri::command]
pub fn close_mini(app: AppHandle) -> tauri::Result<()> {
    match app.get_webview_window(LABEL) {
        Some(window) => window.close(),
        None => Ok(()),
    }
}

/// The mini player's way back to the main window.
#[tauri::command]
pub fn show_main(app: AppHandle) {
    link::show(&app);
}

/// Shows the open mini player in front, if there is one.
fn focus(app: &AppHandle) -> bool {
    let Some(window) = app.get_webview_window(LABEL) else { return false };
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
    true
}

/// Bottom right of the screen the player is on, as logical pixels. Used only the first time:
/// after that the window-state plugin puts the mini player back where it was.
fn corner(app: &AppHandle) -> Option<(f64, f64)> {
    let monitor = app.get_webview_window("main")?.current_monitor().ok()??;
    let area = monitor.work_area();
    let end: LogicalPosition<f64> = tauri::PhysicalPosition::new(
        area.position.x + area.size.width as i32,
        area.position.y + area.size.height as i32,
    )
    .to_logical(monitor.scale_factor());
    Some((end.x - WIDTH - 24.0, end.y - HEIGHT - 24.0))
}
