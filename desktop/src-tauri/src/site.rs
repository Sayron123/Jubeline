use std::{sync::mpsc, time::Duration};
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent},
    AppHandle, Manager, Runtime, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

/// The hosted site's origin, checked and set by cli.mjs.
pub const SITE: &str = env!("APP_URL");

const FAIL: &str = "Old data unavailable";

/// Everything the old hosted UI stored. The origin check skips browser error pages.
const READ: &str = "location.origin === SITE \
    ? Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^(jubeline:|sb-)/.test(k))) \
    : null";

fn is_site(url: &Url) -> bool {
    url.origin().ascii_serialization() == SITE
}

/// Opens the window described in tauri.conf.json.
pub fn open_main(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    guard(WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?).build()
}

/// The rules every window of the app's own pages gets: it can never show the hosted site, and links to it,
/// or any other new window, go to the system browser.
pub fn guard<'a, R: Runtime, M: Manager<R>>(builder: WebviewWindowBuilder<'a, R, M>) -> WebviewWindowBuilder<'a, R, M> {
    builder
        // macOS also asks about iframes here, so this can't be "bundled pages only": that would block
        // YouTube and the /embed.html page the macOS app plays it through.
        .on_navigation(|url| !is_site(url) || url.path() == "/embed.html")
        .on_new_window(|url, _| {
            if url.scheme() == "https" && url.domain() != Some("tauri.localhost") {
                let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
}

/// Reads the local data of versions that loaded the hosted site, as a JSON object of localStorage items.
/// It opens a page of that origin in a hidden window that has no access to native commands.
#[tauri::command]
pub async fn old_data(app: AppHandle) -> Result<String, &'static str> {
    let url = Url::parse(&format!("{SITE}/api/health")).map_err(|_| FAIL)?;
    let (tx, rx) = mpsc::channel();
    let window = WebviewWindowBuilder::new(&app, "old-data", WebviewUrl::External(url))
        .visible(false)
        .on_page_load(move |view, load| {
            if load.event() == PageLoadEvent::Finished {
                let tx = tx.clone();
                let _ = view.eval_with_callback(READ.replace("SITE", &format!("{SITE:?}")), move |json| {
                    let _ = tx.send(json);
                });
            }
        })
        .build()
        .map_err(|_| FAIL)?;
    let found = tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(8))).await;
    let _ = window.destroy();
    match found {
        Ok(Ok(json)) if json.starts_with('{') => Ok(json),
        _ => Err(FAIL),
    }
}
