use keyring::{Entry, Error};

use crate::site::SITE;

const FAIL: &str = "Key store unavailable";

/// The key store entry for a kind of key. It is named after the hosted site so that keys saved by
/// versions that loaded the site still work. "youtube" is here only so that an old key can be deleted.
/// Only bundled content can call these commands.
fn service(kind: &str) -> Result<String, &'static str> {
    if !matches!(kind, "youtube" | "gemini" | "ai" | "anthropic") {
        return Err("Invalid key type");
    }
    Ok(format!("Jubeline:{SITE}"))
}

/// What an API key may look like: 10 to 256 ASCII letters, digits, `-`, `_` or `.`. The dot is there
/// because Google AI Studio now also issues keys that start with `AQ.`. Nothing else passes, so a key
/// is always safe in a request header. This is the same rule as `features/auth/key-format.ts`: change
/// both together.
fn valid_key(key: &str) -> bool {
    (10..=256).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
}

#[tauri::command]
pub fn read_key(kind: String) -> Result<String, &'static str> {
    let name = service(&kind)?;
    let entry = Entry::new(&name, &kind).map_err(|_| FAIL)?;
    match entry.get_secret() {
        Ok(bytes) => String::from_utf8(bytes).map_err(|_| FAIL),
        Err(Error::NoEntry) => Ok(String::new()),
        Err(_) => Err(FAIL),
    }
}

#[tauri::command]
pub fn write_key(kind: String, key: String) -> Result<(), &'static str> {
    let name = service(&kind)?;
    let entry = Entry::new(&name, &kind).map_err(|_| FAIL)?;
    if key.is_empty() {
        return match entry.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(_) => Err(FAIL),
        };
    }
    if kind == "youtube" || !valid_key(&key) {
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

#[test]
fn keys_with_a_dot_are_accepted() {
    for key in ["AQ.example_key-123", "abcdefghij", "a-b_c-d_e1"] {
        assert!(valid_key(key), "{key}");
    }
    assert!(valid_key(&"x".repeat(256)));
}

#[test]
fn keys_of_the_wrong_length_are_refused() {
    assert!(!valid_key(&"a".repeat(9)));
    assert!(!valid_key(&"a".repeat(257)));
    assert!(!valid_key(""));
}

#[test]
fn keys_that_could_break_a_header_are_refused() {
    for key in [
        "AQ.example key-123",
        "AQ.example_key-123\n",
        "AQ.example\r\nx-evil: 1",
        "AQ.example/key-123",
        "AQ.example?key=123",
        "AQ.example_key-123é",
        "AQ.example_key-123\0",
    ] {
        assert!(!valid_key(key), "{key:?}");
    }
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
