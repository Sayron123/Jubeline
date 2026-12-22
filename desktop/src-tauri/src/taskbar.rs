//! Song buttons in the taskbar: hovering Jubeline's taskbar icon shows Previous, Start or Pause, and Next
//! under the window's preview (Windows calls it a thumbnail toolbar), as other music players do. Windows 11
//! has no supported way to put controls inside the taskbar bar itself.
//!
//! The page says what the buttons show (taskbar()). A click goes back to the page as a `jubeline-taskbar`
//! event, which runs the same player actions as the media keys (features/player/hooks/shortcuts.ts).
//! Windows only: elsewhere the command does nothing.

use tauri::{Runtime, WebviewWindow};

/// What the buttons show: Pause or Start, and which of the three can be pressed.
#[derive(Clone, Copy, Default, PartialEq)]
struct Show {
    playing: bool,
    play: bool,
    prev: bool,
    next: bool,
}

/// Longest song title kept for the preview's tooltip.
#[cfg(windows)]
const MAX_TITLE: usize = 200;

/// Sets the taskbar buttons: `playing` picks Pause or Start, `play`, `prev` and `next` say which can be
/// pressed, and `title` (the song) becomes the preview's tooltip, or the window title again when missing.
#[tauri::command]
pub fn taskbar(window: WebviewWindow, playing: bool, play: bool, prev: bool, next: bool, title: Option<String>) {
    #[cfg(windows)]
    {
        let show = Show { playing, play, prev, next };
        let title = title
            .map(|t| t.chars().filter(|c| !c.is_control()).take(MAX_TITLE).collect::<String>())
            .filter(|t| !t.trim().is_empty());
        let _ = window.run_on_main_thread(move || win::set(show, title));
    }
    #[cfg(not(windows))]
    let _ = (window, playing, play, prev, next, title);
}

/// Sets the buttons up on the main window. They appear once Windows says the window's taskbar button exists,
/// and again whenever Explorer restarts.
pub fn attach<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        let view = window.clone();
        win::attach(
            hwnd.0 as _,
            std::rc::Rc::new(move |action| {
                let _ = view.eval(format!(
                    "window.dispatchEvent(new CustomEvent('jubeline-taskbar',{{detail:'{action}'}}))"
                ));
            }),
        );
    }
    #[cfg(not(windows))]
    let _ = window;
}

/// Greys the buttons out and drops the song title. Called when a page starts loading: until the player is
/// back, nothing would answer a click.
pub fn reset<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(windows)]
    let _ = window.run_on_main_thread(|| win::set(Show::default(), None));
    #[cfg(not(windows))]
    let _ = window;
}

#[cfg(windows)]
mod win {
    use super::Show;
    use std::{cell::RefCell, ffi::c_void, ptr::null_mut, rc::Rc};
    use windows_sys::{
        core::{GUID, HRESULT, PCWSTR},
        Win32::{
            Foundation::{HWND, LPARAM, LRESULT, WPARAM},
            Graphics::Gdi::*,
            System::{Com::*, Registry::*},
            UI::{HiDpi::*, Shell::*, WindowsAndMessaging::*},
        },
    };

    /// The part of ITaskbarList3 used here. windows-sys has no COM interfaces, so its function table is
    /// written out in the order of shobjidl_core.h: IUnknown, ITaskbarList, ITaskbarList2, ITaskbarList3.
    /// Entries not called are plain numbers of the same size.
    #[repr(C)]
    struct Vtbl {
        _query_interface: usize,
        _add_ref: usize,
        release: unsafe extern "system" fn(*mut List) -> u32,
        hr_init: unsafe extern "system" fn(*mut List) -> HRESULT,
        _add_tab: usize,
        _delete_tab: usize,
        _activate_tab: usize,
        _set_active_alt: usize,
        _mark_fullscreen_window: usize,
        _set_progress_value: usize,
        _set_progress_state: usize,
        _register_tab: usize,
        _unregister_tab: usize,
        _set_tab_order: usize,
        _set_tab_active: usize,
        thumb_bar_add_buttons: unsafe extern "system" fn(*mut List, HWND, u32, *const THUMBBUTTON) -> HRESULT,
        thumb_bar_update_buttons: unsafe extern "system" fn(*mut List, HWND, u32, *const THUMBBUTTON) -> HRESULT,
        _thumb_bar_set_image_list: usize,
        _set_overlay_icon: usize,
        set_thumbnail_tooltip: unsafe extern "system" fn(*mut List, HWND, PCWSTR) -> HRESULT,
    }

    #[repr(C)]
    struct List {
        vtbl: *const Vtbl,
    }

    const IID_ITASKBARLIST3: GUID = GUID::from_u128(0xea1afb91_9e28_4b86_90e9_9e9f8a5eefaf);
    /// Any number of our own, to find this subclass again.
    const SUBCLASS: usize = 0x4a75_6265;
    /// The buttons, left to right, and the action each one's click sends to the page.
    const ACTIONS: [&str; 3] = ["prev", "play", "next"];

    /// Everything about the buttons. Only the main thread touches it: the window's messages arrive there,
    /// and the command hands its work over with run_on_main_thread. The taskbar object is single-threaded
    /// COM too, made on that thread (tao starts COM there for WebView2).
    struct Bar {
        hwnd: HWND,
        /// The TaskbarButtonCreated message number, which Windows picks when the app starts.
        created: u32,
        /// Made the first time it is needed; null until then, or while Explorer can't make it.
        list: *mut List,
        /// Whether ThumbBarAddButtons worked on the current taskbar button. It can be called only once per
        /// button; later changes go through ThumbBarUpdateButtons.
        added: bool,
        show: Show,
        title: Option<Vec<u16>>,
        icons: Option<Icons>,
        send: Rc<dyn Fn(&'static str)>,
    }

    thread_local! {
        static BAR: RefCell<Option<Bar>> = const { RefCell::new(None) };
    }

    /// Runs `f` on the buttons, unless they are not set up or already in use further up this thread's stack:
    /// a call to Explorer can wait for an answer, and Windows delivers other messages to the window meanwhile.
    fn with<T>(f: impl FnOnce(&mut Bar) -> T) -> Option<T> {
        BAR.with(|bar| bar.try_borrow_mut().ok()?.as_mut().map(f))
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    pub fn attach(hwnd: HWND, send: Rc<dyn Fn(&'static str)>) {
        // SAFETY: plain calls on this app's own window, from the thread that owns it; the strings are
        // NUL-terminated and live through the calls.
        unsafe {
            let created = RegisterWindowMessageW(wide("TaskbarButtonCreated").as_ptr());
            if created == 0 {
                return;
            }
            // Lets Explorer's messages through even when Jubeline runs as administrator and Explorer does not.
            ChangeWindowMessageFilterEx(hwnd, created, MSGFLT_ALLOW, null_mut());
            ChangeWindowMessageFilterEx(hwnd, WM_COMMAND, MSGFLT_ALLOW, null_mut());
            let bar = Bar {
                hwnd,
                created,
                list: null_mut(),
                added: false,
                show: Show::default(),
                title: None,
                icons: None,
                send,
            };
            BAR.with(|slot| {
                if let Ok(mut slot) = slot.try_borrow_mut() {
                    *slot = Some(bar);
                }
            });
            if SetWindowSubclass(hwnd, Some(on_message), SUBCLASS, 0) == 0 {
                BAR.with(|slot| slot.borrow_mut().take());
                return;
            }
        }
        // The taskbar button may already exist; if not, this fails quietly and TaskbarButtonCreated follows.
        with(apply);
    }

    pub fn set(show: Show, title: Option<String>) {
        with(|bar| {
            let title = title.map(|t| wide(&t));
            if bar.show != show || bar.title != title {
                bar.show = show;
                bar.title = title;
                apply(bar);
            }
        });
    }

    /// Shows `bar.show` and `bar.title` on the taskbar button, adding the buttons the first time.
    fn apply(bar: &mut Bar) {
        // SAFETY: `list` is a live ITaskbarList3 made on this thread (or null, checked); the buttons array and
        // the strings live through each call.
        unsafe {
            if bar.list.is_null() {
                let mut list: *mut c_void = null_mut();
                let made = CoCreateInstance(&TaskbarList, null_mut(), CLSCTX_INPROC_SERVER, &IID_ITASKBARLIST3, &mut list);
                if made < 0 || list.is_null() {
                    return;
                }
                let list = list as *mut List;
                if ((*(*list).vtbl).hr_init)(list) < 0 {
                    ((*(*list).vtbl).release)(list);
                    return;
                }
                bar.list = list;
            }
            let icons = bar.icons.get_or_insert_with(Icons::make);
            let buttons = buttons(bar.show, icons);
            let table = &*(*bar.list).vtbl;
            if !bar.added {
                bar.added = (table.thumb_bar_add_buttons)(bar.list, bar.hwnd, 3, buttons.as_ptr()) >= 0;
                if !bar.added {
                    return;
                }
            } else {
                (table.thumb_bar_update_buttons)(bar.list, bar.hwnd, 3, buttons.as_ptr());
            }
            let tip = bar.title.as_ref().map_or(std::ptr::null(), |t| t.as_ptr());
            (table.set_thumbnail_tooltip)(bar.list, bar.hwnd, tip);
        }
    }

    fn buttons(show: Show, icons: &Icons) -> [THUMBBUTTON; 3] {
        let play = if show.playing { ("Pause", icons.pause) } else { ("Start", icons.play) };
        let all = [("Previous", icons.prev, show.prev), (play.0, play.1, show.play), ("Next", icons.next, show.next)];
        let mut out = [THUMBBUTTON::default(); 3];
        for (i, ((tip, icon, on), button)) in all.into_iter().zip(&mut out).enumerate() {
            button.dwMask = THB_ICON | THB_TOOLTIP | THB_FLAGS;
            button.iId = i as u32;
            button.hIcon = icon;
            button.dwFlags = if on { THBF_ENABLED } else { THBF_DISABLED };
            for (to, from) in button.szTip.iter_mut().zip(tip.encode_utf16()) {
                *to = from;
            }
        }
        out
    }

    unsafe extern "system" fn on_message(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _id: usize,
        _data: usize,
    ) -> LRESULT {
        match msg {
            // A button click: the high word says it came from the preview, the low word which button.
            WM_COMMAND if (wparam >> 16) as u32 & 0xffff == THBN_CLICKED => {
                if let Some(&action) = ACTIONS.get(wparam & 0xffff) {
                    // The page is told after the buttons are let go, so the eval never runs while they are in use.
                    if let Some(send) = with(|bar| bar.send.clone()) {
                        send(action);
                    }
                    return 0;
                }
            }
            // The light or dark Windows look may have changed: redraw the icons in the other colour.
            WM_SETTINGCHANGE => {
                with(|bar| {
                    if bar.icons.as_ref().is_some_and(|icons| icons.light != light()) {
                        let old = bar.icons.take();
                        apply(bar);
                        drop(old);
                    }
                });
            }
            WM_NCDESTROY => {
                RemoveWindowSubclass(hwnd, Some(on_message), SUBCLASS);
                if let Some(bar) = BAR.with(|slot| slot.try_borrow_mut().ok().and_then(|mut s| s.take())) {
                    if !bar.list.is_null() {
                        ((*(*bar.list).vtbl).release)(bar.list);
                    }
                }
            }
            // A new taskbar button: the app just started, or Explorer restarted and lost the old buttons.
            _ if with(|bar| bar.created == msg).unwrap_or(false) => {
                with(|bar| {
                    bar.added = false;
                    apply(bar);
                });
            }
            _ => {}
        }
        DefSubclassProc(hwnd, msg, wparam, lparam)
    }

    /// Whether Windows uses its light look for the taskbar and its previews, where dark icons are needed.
    fn light() -> bool {
        let key = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize");
        let name = wide("SystemUsesLightTheme");
        let mut value = 0u32;
        let mut size = 4u32;
        // SAFETY: reads one DWORD into `value`, whose size is passed in `size`.
        let read = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                key.as_ptr(),
                name.as_ptr(),
                RRF_RT_REG_DWORD,
                null_mut(),
                &mut value as *mut u32 as *mut c_void,
                &mut size,
            )
        };
        read == 0 && value == 1
    }

    /// The four button pictures, drawn when first needed at the taskbar's small-icon size.
    struct Icons {
        light: bool,
        prev: HICON,
        play: HICON,
        pause: HICON,
        next: HICON,
    }

    /// A filled shape on a 16 by 16 grid: a rectangle (left, top, right, bottom) or a triangle.
    enum Shape {
        Rect(f32, f32, f32, f32),
        Tri([(f32, f32); 3]),
    }

    impl Icons {
        fn make() -> Icons {
            use Shape::*;
            let light = light();
            // SAFETY: no arguments that point anywhere.
            let size = unsafe { GetSystemMetricsForDpi(SM_CXSMICON, GetDpiForSystem()) }.clamp(16, 64);
            let draw = |shapes: &[Shape]| draw(size, light, shapes);
            Icons {
                light,
                prev: draw(&[Rect(3.0, 3.0, 5.0, 13.0), Tri([(13.0, 3.0), (13.0, 13.0), (5.5, 8.0)])]),
                play: draw(&[Tri([(4.5, 2.5), (4.5, 13.5), (13.0, 8.0)])]),
                pause: draw(&[Rect(4.0, 3.0, 7.0, 13.0), Rect(9.0, 3.0, 12.0, 13.0)]),
                next: draw(&[Rect(11.0, 3.0, 13.0, 13.0), Tri([(3.0, 3.0), (3.0, 13.0), (10.5, 8.0)])]),
            }
        }
    }

    impl Drop for Icons {
        fn drop(&mut self) {
            for icon in [self.prev, self.play, self.pause, self.next] {
                if !icon.is_null() {
                    // SAFETY: icons made by CreateIconIndirect here, destroyed once.
                    unsafe { DestroyIcon(icon) };
                }
            }
        }
    }

    fn inside(shape: &Shape, x: f32, y: f32) -> bool {
        match *shape {
            Shape::Rect(l, t, r, b) => x >= l && x < r && y >= t && y < b,
            Shape::Tri([a, b, c]) => {
                let side = |(x1, y1): (f32, f32), (x2, y2): (f32, f32)| (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
                let (d1, d2, d3) = (side(a, b), side(b, c), side(c, a));
                (d1 >= 0.0 && d2 >= 0.0 && d3 >= 0.0) || (d1 <= 0.0 && d2 <= 0.0 && d3 <= 0.0)
            }
        }
    }

    /// Draws `shapes` as a `size`-pixel icon, white on the dark look and near-black on the light one, with
    /// soft edges (each pixel is tested at 4 by 4 points), so it stays sharp at any display scaling.
    fn draw(size: i32, light: bool, shapes: &[Shape]) -> HICON {
        const N: usize = 4;
        let shade: u8 = if light { 0x1c } else { 0xff };
        let step = 16.0 / size as f32;
        let mut pixels = Vec::with_capacity((size * size) as usize);
        for py in 0..size {
            for px in 0..size {
                let mut hits = 0;
                for sy in 0..N {
                    for sx in 0..N {
                        let x = (px as f32 + (sx as f32 + 0.5) / N as f32) * step;
                        let y = (py as f32 + (sy as f32 + 0.5) / N as f32) * step;
                        hits += shapes.iter().any(|s| inside(s, x, y)) as u32;
                    }
                }
                let alpha = (hits * 255 / (N * N) as u32) as u8;
                // Blue, green, red, alpha: icons take straight (not premultiplied) alpha.
                pixels.push(u32::from_le_bytes([shade, shade, shade, alpha]));
            }
        }
        // SAFETY: the DIB section is size x size x 32 bits, which is exactly `pixels`; both bitmaps are deleted
        // after CreateIconIndirect, which keeps its own copies.
        unsafe {
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: size,
                    biHeight: -size, // top row first
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB,
                    ..std::mem::zeroed()
                },
                ..std::mem::zeroed()
            };
            let mut bits: *mut c_void = null_mut();
            let color = CreateDIBSection(null_mut(), &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
            if color.is_null() || bits.is_null() {
                return null_mut();
            }
            std::ptr::copy_nonoverlapping(pixels.as_ptr(), bits as *mut u32, pixels.len());
            // The colour's alpha decides what shows; the mask still has to exist. Rows are padded to 16 bits.
            let mask_bits = vec![0u8; (((size + 15) / 16) * 2 * size) as usize];
            let mask = CreateBitmap(size, size, 1, 1, mask_bits.as_ptr() as *const c_void);
            let icon = CreateIconIndirect(&ICONINFO { fIcon: 1, xHotspot: 0, yHotspot: 0, hbmMask: mask, hbmColor: color });
            DeleteObject(color);
            if !mask.is_null() {
                DeleteObject(mask);
            }
            icon
        }
    }
}
