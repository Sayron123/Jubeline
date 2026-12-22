//! The pop-out look: Puff sits half above the player, over the desktop.
//!
//! On Windows the player and mini player windows are see-through, and each page tells Rust the shape it
//! covers (shape()). Windows then draws, and sends clicks to, only that shape, so the empty space beside
//! Puff lets clicks through to whatever is behind the window. macOS keeps the opaque window: see-through
//! web views there need Tauri's macos-private-api feature, which App Store review rejects.

use tauri::{Runtime, WebviewWindow, WebviewWindowBuilder};

/// A see-through window with no system shadow: the shadow would follow the whole rectangle,
/// strip above the player included, rather than the shape. No redirection bitmap either: Windows keeps
/// that copy of the window white wherever the web view has not drawn, which showed as a white box around
/// Puff once the shape let that part of the strip through.
pub fn see_through<'a, R: Runtime, M: tauri::Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
) -> WebviewWindowBuilder<'a, R, M> {
    #[cfg(windows)]
    let builder = builder.transparent(true).shadow(false).no_redirection_bitmap(true);
    builder
}

/// Larger than any screen: the window's own edges cut the player's part of the shape, so it needs no
/// update when the window is resized.
#[cfg(windows)]
const FAR: i32 = 1 << 16;
/// Limits on what a page may ask for, so a wrong value can't leave a window too small to see or click.
#[cfg(windows)]
const MAX_TOP: u32 = 160;
#[cfg(windows)]
const MAX_PUFF: u32 = 400;

/// Sets the calling window's shape, in physical pixels from its top-left corner: everything from `top`
/// down (the player), plus Puff's box. top 0 with no box gives the whole window back, which is also what
/// the page sends when it leaves the player. A maximized window always keeps the whole window.
///
/// Does nothing on other platforms, where the page never asks.
#[tauri::command]
pub fn shape(window: WebviewWindow, top: u32, puff: Option<[u32; 4]>) {
    #[cfg(windows)]
    {
        let whole = top == 0 && puff.is_none();
        if whole || top > MAX_TOP || window.is_maximized().unwrap_or(true) {
            reset(&window);
            return;
        }
        // Too large a box is cut down rather than dropped, so Puff stays visible on very high scaling.
        let puff = puff.map(|[x, y, w, h]| [x, y, w.min(MAX_PUFF), h.min(MAX_PUFF)]);
        let Ok(hwnd) = window.hwnd() else { return };
        // SAFETY: plain GDI calls on handles made here. After SetWindowRgn succeeds the system owns the
        // region; until then, and on failure, it is deleted here.
        unsafe {
            use windows_sys::Win32::Graphics::Gdi::*;
            let rgn = CreateRectRgn(0, top as i32, FAR, FAR);
            if rgn.is_null() {
                return;
            }
            if let Some([x, y, w, h]) = puff {
                let (x, y) = (x.min(FAR as u32) as i32, y.min(top) as i32);
                let bubble = CreateRectRgn(x, y, x + w as i32, y + h as i32);
                if !bubble.is_null() {
                    CombineRgn(rgn, rgn, bubble, RGN_OR);
                    DeleteObject(bubble);
                }
            }
            if SetWindowRgn(hwnd.0 as _, rgn, 1) == 0 {
                DeleteObject(rgn);
            }
        }
    }
    #[cfg(not(windows))]
    let _ = (window, top, puff);
}

/// Gives the window its whole rectangle back. Called when it is maximized: there is nothing above to
/// pop out over.
pub fn reset<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        // SAFETY: a null region means "no region"; nothing to free.
        unsafe { windows_sys::Win32::Graphics::Gdi::SetWindowRgn(hwnd.0 as _, std::ptr::null_mut(), 1) };
    }
    #[cfg(not(windows))]
    let _ = window;
}

/// Starts resizing from the player's top edge or a top corner. Tauri's own edges sit at the window's
/// top, which is the see-through strip above the player, outside the shape.
#[tauri::command]
pub fn resize_top(window: WebviewWindow, edge: &str) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::{Input::KeyboardAndMouse::ReleaseCapture, WindowsAndMessaging::*};
        let hit = match edge {
            "n" => HTTOP,
            "nw" => HTTOPLEFT,
            "ne" => HTTOPRIGHT,
            _ => return,
        };
        let Ok(hwnd) = window.hwnd() else { return };
        // Same as Tauri's start_resize_dragging: give up the web view's mouse capture, then let Windows
        // run its own resize loop as if the frame's edge had been pressed.
        // SAFETY: a message to this app's own window, with the cursor position packed into lparam as
        // Windows expects (two 16-bit screen coordinates); no pointers are passed.
        unsafe {
            let mut at = windows_sys::Win32::Foundation::POINT { x: 0, y: 0 };
            GetCursorPos(&mut at);
            let packed = (at.x as u16 as u32 | (at.y as u16 as u32) << 16) as isize;
            ReleaseCapture();
            PostMessageW(hwnd.0 as _, WM_NCLBUTTONDOWN, hit as usize, packed);
        }
    }
    #[cfg(not(windows))]
    let _ = (window, edge);
}
