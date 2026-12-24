//! The desktop mini player: the main window itself shrinks to a small window that stays on top, and grows
//! back. The page only changes its styles (features/player/ui/player.tsx), so the YouTube player is never
//! moved or reloaded and the song keeps playing.
//!
//! The page also shrinks a minimized window when a song plays, so the video is always on screen (the rule in
//! features/player/lib/away.ts). A minimized window reports a position of about -32000 and a size of 0 and
//! forgets that it was maximized, so it is brought back unseen first (`Unseen`) and measured after.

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

/// Shrinks the main window to the mini player (`on`) or puts it back as it was. A minimized window comes back
/// as the mini player without taking focus; so does a minimized mini player. Locks are never held while the
/// window changes: resizing sends window events at once, and their handler asks whether it is small.
#[tauri::command]
pub fn shrink(window: WebviewWindow, small: State<'_, Small>, on: bool) -> tauri::Result<()> {
    if on && small.is_on() {
        if window.is_minimized()? {
            if window.is_fullscreen()? {
                let _unseen = Unseen::lift(&window);
                end_full(&window)?;
            } else {
                show_quietly(&window);
            }
        }
        return Ok(());
    }
    if on == small.is_on() {
        return Ok(());
    }
    if on {
        // Kept until the end of this block: the window stays invisible until it is the mini player.
        let unseen = if window.is_minimized()? { Some(Unseen::lift(&window)) } else { None };
        end_full(&window)?;
        let maximized = unseen.as_ref().is_some_and(|u| u.maximized) || window.is_maximized()?;
        if window.is_maximized()? {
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
        end_full(&window)?;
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
///
/// A window that fills the screen leaves that first, unseen, or the screen's size would be saved as its own.
pub fn before_close<R: Runtime>(window: &WebviewWindow<R>) {
    let full = window.is_fullscreen().unwrap_or(false);
    let Some(normal) = window.state::<Small>().take() else {
        if full {
            let _unseen = Unseen::lift(window);
            if end_full(window).is_ok() {
                let _ = window.app_handle().save_window_state(crate::KEPT);
            }
            // Before it is seen again. The app is closing.
            let _ = window.hide();
        }
        return;
    };
    // A minimized window can't be resized, and the window-state plugin would save the mini player's size it
    // last saw. Closing from the taskbar while the mini player is minimized needs this.
    let _unseen = if full || window.is_minimized().unwrap_or(false) { Some(Unseen::lift(window)) } else { None };
    let _ = end_full(window);
    // Before hiding: un-maximizing a hidden window would show it again.
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    }
    let _ = window.hide();
    if grow(window, &normal).is_ok() {
        let _ = window.app_handle().save_window_state(crate::KEPT);
    }
}

/// Ends full screen for the window, which puts it back as it was, maximized or not. The page is told to leave
/// afterwards (features/player/hooks/away.ts); the other way round, a minimized window would be measured while it
/// still fills the screen. Windows also brings the window to the front for this, so the front goes back to
/// whatever the user was working in.
fn end_full<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    if !window.is_fullscreen()? {
        return Ok(());
    }
    #[cfg(windows)]
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, SetForegroundWindow};
    // SAFETY: only reads which window is in front.
    #[cfg(windows)]
    let front = unsafe { GetForegroundWindow() };
    window.set_fullscreen(false)?;
    // SAFETY: a window that closed in the meantime only makes the call fail.
    #[cfg(windows)]
    unsafe {
        if !front.is_null() && GetForegroundWindow() != front {
            SetForegroundWindow(front);
        }
    }
    Ok(())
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

/// A minimized window brought back without being seen and without taking focus. On Windows it is cloaked
/// (DWM draws nothing of it, not even the restore animation) until this is dropped, and comes back as it was
/// before it was minimized, except maximized: it comes back at its normal size, and `maximized` says it was.
struct Unseen<'a, R: Runtime> {
    #[cfg_attr(not(windows), allow(dead_code))]
    window: &'a WebviewWindow<R>,
    maximized: bool,
}

impl<'a, R: Runtime> Unseen<'a, R> {
    #[cfg(windows)]
    fn lift(window: &'a WebviewWindow<R>) -> Self {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetWindowPlacement, SetWindowPlacement, ShowWindow, SW_SHOWNOACTIVATE, WINDOWPLACEMENT,
            WPF_RESTORETOMAXIMIZED,
        };
        let mut maximized = false;
        if let Ok(hwnd) = window.hwnd() {
            let hwnd = hwnd.0 as _;
            cloak(hwnd, true);
            // SAFETY: hwnd is this app's own live window, and the struct's length is set as the API requires.
            unsafe {
                let mut place: WINDOWPLACEMENT = std::mem::zeroed();
                place.length = std::mem::size_of::<WINDOWPLACEMENT>() as u32;
                if GetWindowPlacement(hwnd, &mut place) != 0 && place.flags & WPF_RESTORETOMAXIMIZED != 0 {
                    // Restoring it maximized and then un-maximizing would take focus. The placement given back
                    // is the one just read, so its normal rectangle stays in the same coordinates.
                    maximized = true;
                    place.flags &= !WPF_RESTORETOMAXIMIZED;
                    place.showCmd = SW_SHOWNOACTIVATE as u32;
                    SetWindowPlacement(hwnd, &place);
                } else {
                    // Not through the placement: a window snapped to half the screen comes back snapped.
                    ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                }
            }
        }
        // No-op now; it brings Tauri's own note of the window back in line with Windows.
        let _ = window.unminimize();
        Self { window, maximized }
    }

    /// Elsewhere there is no cloak: the window comes back in sight, and may take focus.
    #[cfg(not(windows))]
    fn lift(window: &'a WebviewWindow<R>) -> Self {
        let _ = window.unminimize();
        Self { window, maximized: false }
    }
}

impl<R: Runtime> Drop for Unseen<'_, R> {
    /// Also on an early error return, so the window is never left invisible.
    fn drop(&mut self) {
        #[cfg(windows)]
        if let Ok(hwnd) = self.window.hwnd() {
            cloak(hwnd.0 as _, false);
        }
    }
}

/// Hides a window from view while it stays shown and keeps its place, or shows it again.
#[cfg(windows)]
fn cloak(hwnd: windows_sys::Win32::Foundation::HWND, on: bool) {
    use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CLOAK};
    let value: i32 = on.into();
    // SAFETY: the attribute reads a 4-byte BOOL from a pointer that lives for the call. A failure only leaves
    // the window as it was, which is shown, as the restore animation would show it.
    unsafe {
        DwmSetWindowAttribute(hwnd, DWMWA_CLOAK as u32, (&value as *const i32).cast(), 4);
    }
}

/// Brings the minimized mini player back where it was, on top, without taking focus.
fn show_quietly<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        use windows_sys::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
        // SAFETY: hwnd is this app's own live window.
        unsafe { ShowWindow(hwnd.0 as _, SW_SHOWNOACTIVATE) };
    }
    // On Windows a no-op that keeps Tauri's note of the window in line; elsewhere it does the work.
    let _ = window.unminimize();
}
