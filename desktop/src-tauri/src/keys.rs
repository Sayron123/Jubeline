use keyring::{Entry, Error};
use tauri::{Manager, WebviewUrl, WebviewWindow};

const FAIL: &str = "Key store unavailable";

fn service(window: &WebviewWindow, kind: &str) -> Result<String, &'static str> {
    if !matches!(kind, "youtube" | "gemini" | "ai" | "anthropic") {
        return Err("Invalid key type");
    }
    let WebviewUrl::External(url) = &window.app_handle().config().app.windows[0].url else {
        return Err(FAIL);
    };
    if url.scheme() != "https" || window.url().map_err(|_| FAIL)?.origin() != url.origin() {
        return Err(FAIL);
    }
    Ok(format!("Jubeline:{}", url.origin().ascii_serialization()))
}

#[tauri::command]
pub fn read_key(window: WebviewWindow, kind: String) -> Result<String, &'static str> {
    let name = service(&window, &kind)?;
    let entry = Entry::new(&name, &kind).map_err(|_| FAIL)?;
    match entry.get_secret() {
        Ok(bytes) => String::from_utf8(bytes).map_err(|_| FAIL),
        Err(Error::NoEntry) => Ok(String::new()),
        Err(_) => Err(FAIL),
    }
}

#[tauri::command]
pub fn write_key(window: WebviewWindow, kind: String, key: String) -> Result<(), &'static str> {
    let name = service(&window, &kind)?;
    let entry = Entry::new(&name, &kind).map_err(|_| FAIL)?;
    if key.is_empty() {
        return match entry.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(_) => Err(FAIL),
        };
    }
    if !(10..=256).contains(&key.len())
        || !key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    {
        return Err("Invalid key format");
    }
    #[cfg(windows)]
    return write_local(&name, &kind, key.into_bytes());
    #[cfg(not(windows))]
    entry.set_secret(key.as_bytes()).map_err(|_| FAIL)
}

#[cfg(windows)]
fn write_local(name: &str, kind: &str, mut bytes: Vec<u8>) -> Result<(), &'static str> {
    use windows_sys::Win32::Security::Credentials::{
        CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    };

    let mut target: Vec<_> = format!("{kind}.{name}\0").encode_utf16().collect();
    let mut usr: Vec<_> = format!("{kind}\0").encode_utf16().collect();
    let cred = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: target.as_mut_ptr(),
        UserName: usr.as_mut_ptr(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        CredentialBlob: bytes.as_mut_ptr(),
        CredentialBlobSize: bytes.len() as u32,
        ..Default::default()
    };
    let saved = unsafe { CredWriteW(&cred, 0) };
    bytes.fill(0);
    if saved == 0 {
        return Err(FAIL);
    }
    Ok(())
}

#[cfg(all(test, windows))]
#[test]
fn local_key_round_trip() {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let name = format!("Jubeline:test-{}-{nonce}", std::process::id());
    let entry = Entry::new(&name, "test").unwrap();
    assert!(matches!(entry.get_secret(), Err(Error::NoEntry)));
    let data = b"placeholder-only";
    write_local(&name, "test", data.to_vec()).unwrap();
    let read = entry.get_secret();
    entry.delete_credential().unwrap();
    assert!(matches!(entry.get_secret(), Err(Error::NoEntry)));
    assert_eq!(read.unwrap(), data);
}
