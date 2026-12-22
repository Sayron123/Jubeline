//! The desktop mini player: the main window itself shrinks to a small window that stays on top, and grows
//! back. The page only changes its styles (features/player/ui/player.tsx), so the YouTube player is never
//! moved or reloaded and the song keeps playing.

use std::sync::Mutex;
use tauri::{LogicalSize, Manager, PhysicalPosition, PhysicalSize, Runtime, State, WebviewWindow};
use tauri_plugin_window_state::AppHandleExt;

/// The mini player's size, in logical pixels: the 48px strip Puff pops out into, the top bar, a video of
/// at least 200x200 (YouTube's smallest player) and the controls under it.
const WIDTH: f64 = 360.0;
const HEIGHT: f64 = 500.0;
const MIN_WIDTH: f64 = 300.0;
const MIN_HEIGHT: f64 = 488.0;
/// Space kept between the mini player and the screen's edges the first time it opens.
const MARGIN: i32 = 24;

/// What the window looked like before it shrank, to put back afterwards.
struct Normal {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
    /// The user's own "always on top" setting; the mini player is always on top.
    pinned: bool,
}

/// Whether the window is the mini player now, and where the user last left the mini player in this run.
#[derive(Default)]
pub struct Small {
    normal: Mutex<Option<Normal>>,
    spot: Mutex<Option<PhysicalPosition<i32>>>,
}

impl Small {
    pub fn is_on(&self) -> bool {
        self.normal.lock().map(|n| n.is_some()).unwrap_or(false)
    }

    /// Keeps a change to the "always on top" setting made while the window is small, for when it grows back.
    /// Returns false when the window is not small, so the caller applies the setting now.
    pub fn keep_pin(&self, on: bool) -> bool {
        match self.normal.lock().as_deref_mut() {
            Ok(Some(normal)) => {
                normal.pinned = on;
                true
            }
            _ => false,
        }
    }

    fn take(&self) -> Option<Normal> {
        self.normal.lock().ok()?.take()
    }
}

/// Shrinks the main window to the mini player (`on`) or puts it back as it was. Locks are never held while
/// the window changes: resizing sends window events at once, and their handler asks whether it is small.
#[tauri::command]
pub fn shrink(window: WebviewWindow, small: State<'_, Small>, on: bool) -> tauri::Result<()> {
    if on == small.is_on() {
        return Ok(());
    }
    if on {
        let maximized = window.is_maximized()?;
        if maximized {
            window.unmaximize()?;
        }
        let normal = Normal {
            position: window.outer_position()?,
            size: window.inner_size()?,
            maximized,
            pinned: window.is_always_on_top()?,
        };
        if let Ok(mut slot) = small.normal.lock() {
            *slot = Some(normal);
        }
        window.set_min_size(Some(LogicalSize::new(MIN_WIDTH, MIN_HEIGHT)))?;
        window.set_size(LogicalSize::new(WIDTH, HEIGHT))?;
        let spot = small.spot.lock().ok().and_then(|s| *s);
        if let Some(spot) = spot.or_else(|| corner(&window)) {
            window.set_position(spot)?;
        }
        window.set_always_on_top(true)?;
    } else if let Some(normal) = small.take() {
        // Win+Up can maximize the mini player too; its spot is where it was before that.
        if window.is_maximized()? {
            window.unmaximize()?;
        }
        if let (Ok(here), Ok(mut spot)) = (window.outer_position(), small.spot.lock()) {
            *spot = Some(here);
        }
        window.set_always_on_top(normal.pinned)?;
        grow(&window, &normal)?;
        if normal.maximized {
            window.maximize()?;
        }
    }
    crate::report(window.app_handle());
    Ok(())
}

/// Before the app closes while small: puts the normal size and position back, hidden, and saves them, so the
/// next start opens the full player rather than a full player squeezed into the mini player's size.
/// A window that was maximized before it shrank opens at its normal size; maximizing a hidden window would show it.
pub fn before_close<R: Runtime>(window: &WebviewWindow<R>) {
    let Some(normal) = window.state::<Small>().take() else { return };
    // Before hiding: un-maximizing a hidden window would show it again.
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    }
    let _ = window.hide();
    if grow(window, &normal).is_ok() {
        let _ = window.app_handle().save_window_state(crate::KEPT);
    }
}

/// The normal size and position, and the minimum size from tauri.conf.json.
fn grow<R: Runtime>(window: &WebviewWindow<R>, normal: &Normal) -> tauri::Result<()> {
    let config = &window.app_handle().config().app.windows[0];
    if let (Some(width), Some(height)) = (config.min_width, config.min_height) {
        window.set_min_size(Some(LogicalSize::new(width, height)))?;
    }
    window.set_size(normal.size)?;
    window.set_position(normal.position)
}

/// The bottom right corner of the screen the window is on, for the first time it shrinks.
fn corner(window: &WebviewWindow) -> Option<PhysicalPosition<i32>> {
    let monitor = window.current_monitor().ok()??;
    let area = monitor.work_area();
    let size = LogicalSize::new(WIDTH, HEIGHT).to_physical::<i32>(monitor.scale_factor());
    let margin = (MARGIN as f64 * monitor.scale_factor()) as i32;
    Some(PhysicalPosition::new(
        area.position.x + area.size.width as i32 - size.width - margin,
        area.position.y + area.size.height as i32 - size.height - margin,
    ))
}
