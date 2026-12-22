use std::sync::Mutex;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_deep_link::DeepLinkExt;

/// The last link that opened the app, until the UI takes it. It can hold a sign-in code, so never log it.
#[derive(Default)]
pub struct Link(Mutex<Option<String>>);

/// Hands the waiting link to the UI once. features/auth/callback.ts decides whether it means anything.
#[tauri::command]
pub fn take_link(link: State<Link>) -> Option<String> {
    link.0.lock().ok()?.take()
}

/// Collects links with the scheme in tauri.conf.json, both the one that started the app and later ones.
/// On Windows and Linux a later link starts a second copy, which the single-instance plugin forwards here.
pub fn listen(app: &AppHandle) {
    app.manage(Link::default());
    // Installers register the scheme. A development build and a Linux AppImage have none, so they do it here.
    #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
    if app.deep_link().register_all().is_err() {
        eprintln!("Sign-in links could not be registered");
    }
    let handle = app.clone();
    app.deep_link().on_open_url(move |ev| {
        keep(&handle, ev.urls());
        show(&handle);
    });
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        keep(app, urls);
    }
}

fn keep(app: &AppHandle, urls: Vec<Url>) {
    let Some(url) = urls.into_iter().next_back() else { return };
    if let Ok(mut link) = app.state::<Link>().0.lock() {
        *link = Some(url.into());
    }
    // Only a nudge: the link itself never goes into a script. A UI that is still loading asks by itself.
    if let Some(view) = app.get_webview_window("main") {
        let _ = view.eval("window.dispatchEvent(new Event('jubeline-link'))");
    }
}

/// Brings the window back in front of the browser.
pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
