import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CALLBACK, errorIn, EXPIRED, readCallback, withoutAnswer, withoutError } from "./callback.ts";

const id = "0a1b2c3d";
const at = (rest: string) => readCallback(`${CALLBACK}/${id}${rest}`, id);

test("takes the code from the expected link", () => {
  assert.deepEqual(at("?code=4c1f-88"), { code: "4c1f-88" });
});

test("explains a provider error without repeating the link's text", () => {
  const denied = at("?error=access_denied&error_description=Visit+evil.example#error=access_denied&sb=");
  assert.deepEqual(denied, { problem: "Sign-in was cancelled in the browser." });
  assert.deepEqual(at("?error=invalid_request&error_code=flow_state_expired"), { problem: EXPIRED });
  assert.deepEqual(at("?error=server_error&error_description=%3Cb%3E"), { problem: "Sign-in did not work. Try again." });
});

test("a web address's error is explained in our words, never in the link's", () => {
  const site = "https://jubeline.example/login";
  assert.equal(errorIn(site), "");
  assert.equal(errorIn(site + "?code=abc#top"), "");
  assert.equal(errorIn(site + "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid"), "That link ran out or was already used. Ask for a new one.");
  for (const link of ["?error_description=Call+555-0100+now", "?error=Call+555-0100+now", "#error_code=%3Cb%3ECall%20555-0100"])
    assert.equal(errorIn(site + link), "Sign-in did not work. Try again.");
  assert.equal(withoutError(site + "?next=1&error=a&error_code=b&error_description=c#error=a"), "/login?next=1");
});

test("an error wins over a code in the same link", () => {
  assert.deepEqual(at("?code=abc&error=access_denied"), { problem: "Sign-in was cancelled in the browser." });
});

test("ignores any other scheme, host or path", () => {
  for (const link of [
    `https://login-callback/${id}?code=abc`,
    `jubeline://login-callback/${id}?code=abc`,
    `com.sayron123.jubeline://login-callback.evil/${id}?code=abc`,
    `com.sayron123.jubeline://evil@login-callback/${id}?code=abc`,
    `com.sayron123.jubeline:login-callback/${id}?code=abc`,
    `${CALLBACK}?code=abc`,
    `${CALLBACK}/?code=abc`,
    `${CALLBACK}/${id}/more?code=abc`,
    `${CALLBACK}/x/../${id}?code=abc`,
    ` ${CALLBACK}/${id}?code=abc`,
    "not a link",
    "",
  ])
    assert.equal(readCallback(link, id), null, link);
});

test("reads nothing but the code when there are extra parameters", () => {
  assert.deepEqual(at("?next=https%3A%2F%2Fevil.example&code=abc&type=recovery&state=x"), { code: "abc" });
});

test("never takes tokens from a link", () => {
  assert.equal(at("#access_token=a&refresh_token=b&expires_in=3600&token_type=bearer"), null);
  assert.equal(at("?access_token=a&refresh_token=b"), null);
  assert.deepEqual(at("?code=abc&access_token=a#refresh_token=b"), { code: "abc" });
});

test("a code outside the query, or an empty one, is no answer", () => {
  assert.equal(at("#code=abc"), null);
  assert.equal(at("?code="), null);
  assert.equal(at(""), null);
});

test("ignores the link of another sign-in", () => {
  assert.equal(readCallback(`${CALLBACK}/ffff?code=abc`, id), null);
});

test("removes an unused code or token from an address, and nothing else", () => {
  const page = "https://site.example/login";
  assert.equal(withoutAnswer(page + "?code=abc&tab=2#top"), page + "?tab=2#top");
  assert.equal(withoutAnswer(page + "#access_token=a&refresh_token=b&provider_token=c"), page);
  assert.equal(withoutAnswer(page + "?tab=2#top"), null);
  assert.equal(withoutAnswer(page + "?error_description=no"), null);
});

test("on a phone only the site's own address is an answer", () => {
  const base = "https://site.example/auth/return";
  assert.deepEqual(readCallback(`${base}/${id}?code=4c1f-88`, id, base), { code: "4c1f-88" });
  for (const link of [
    `${CALLBACK}/${id}?code=abc`,
    `http://site.example/auth/return/${id}?code=abc`,
    `https://site.example.evil/auth/return/${id}?code=abc`,
    `https://evil@site.example/auth/return/${id}?code=abc`,
    `https://site.example:444/auth/return/${id}?code=abc`,
    `${base}/${id}/more?code=abc`,
    `${base}/ffff?code=abc`,
    `${base}?code=abc`,
  ])
    assert.equal(readCallback(link, id, base), null, link);
  assert.equal(readCallback(`${base}/${id}?code=abc`, id), null);
});

test("the desktop app registers the link's scheme, and no phone app does", () => {
  const read = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
  const scheme = new URL(CALLBACK).protocol.slice(0, -1);
  const desktop = JSON.parse(read("desktop/src-tauri/tauri.conf.json"));
  assert.deepEqual(desktop.plugins["deep-link"].desktop.schemes, [scheme]);
  const claimed = [...read("mobile/android/app/src/main/AndroidManifest.xml").matchAll(/android:scheme="([^"]*)"/g)];
  assert.deepEqual(claimed.map((m) => m[1]), ["https"]);
  assert.doesNotMatch(read("mobile/ios/App/App/Info.plist"), /CFBundleURLSchemes/);
});
