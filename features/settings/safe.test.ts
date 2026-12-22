import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "./cfg.ts";
import { MIN_INTENSITY, clean, conflict, merge, portable, safeUrl } from "./safe.ts";

test("reject duplicate shortcuts and invalid keys", () => {
  assert.equal(conflict(defaults.keys, "play", "n"), "next");
  assert.equal(conflict(defaults.keys, "play", " "), undefined);
  assert.deepEqual(clean({ keys: { ...defaults.keys, mute: "n" } }).keys, defaults.keys);
  assert.deepEqual(clean({ keys: { ...defaults.keys, mute: "escape" } }).keys, defaults.keys);
  assert.equal(clean({ keys: { ...defaults.keys, mute: "x" } }).keys.mute, "x");
});

test("only portable, validated preferences reach sync", () => {
  const data = portable({
    ...defaults,
    tts: "https://voice.invalid",
    mic: "test",
    local: true,
    model: "private",
    mas: { ...defaults.mas, skin: "pengu", secret: "test" },
    apiKey: "test",
    keys: { ...defaults.keys, secret: "test" },
  });
  assert.equal(data.mas.skin, "pengu");
  for (const key of ["apiKey", "tts", "mic", "model", "local", "url", "top"]) assert.ok(!(key in data));
  assert.ok(!("secret" in data.mas || "secret" in data.keys));
  assert.equal(clean({ glass: -1 }).glass, 0);
  assert.equal(clean({ accent: "url(bad)" }).accent, defaults.accent);
});

test("allow HTTPS or loopback endpoints and reject embedded credentials", () => {
  assert.ok(safeUrl("https://test.invalid/speech"));
  assert.ok(safeUrl("http://localhost:11434/v1"));
  for (const bad of [
    "http://localhost.invalid",
    "https://u:p@test.invalid",
    "https://test.invalid/?key=test",
    "file:///etc",
    "",
  ]) {
    assert.equal(safeUrl(bad), false);
  }
});

test("provider settings fall back to safe values", () => {
  assert.equal(clean({}).prov, "compat");
  assert.equal(clean({ prov: "anthropic" }).prov, "anthropic");
  assert.equal(clean({ prov: "x" }).prov, "compat");
  assert.equal(clean({ amodel: "claude haiku!" }).amodel, defaults.amodel);
  assert.equal(clean({ amodel: "claude-haiku-5-5" }).amodel, "claude-haiku-5-5");
});

test("nothing saved gives the defaults", () => {
  for (const raw of [null, undefined, {}]) assert.deepEqual(clean(raw), defaults);
});

test("settings saved before background colors keep their accent on top", () => {
  const { sky: _, ...old } = { ...defaults, accent: "#80ded0", thm: "light" as const };
  const cfg = clean(old);
  assert.deepEqual(cfg.sky, { top: "#80ded0", bottom: defaults.sky.bottom });
  assert.equal(cfg.thm, "light");
  assert.deepEqual(clean({ accent: defaults.accent }).sky, defaults.sky);
});

test("bad background colors fall back one by one", () => {
  assert.deepEqual(clean({ sky: { top: "url(bad)", bottom: "#123456" } }).sky, { top: defaults.sky.top, bottom: "#123456" });
  assert.deepEqual(clean({ sky: { top: "#123456", bottom: "red" } }).sky, { top: "#123456", bottom: defaults.sky.bottom });
  for (const sky of [null, "#123456", 7, []]) assert.deepEqual(clean({ sky }).sky, defaults.sky);
  assert.equal(clean({ intensity: 0 }).intensity, MIN_INTENSITY);
});

test("the background no longer follows the accent once it is saved", () => {
  assert.deepEqual(clean({ ...defaults, accent: "#ff918b" }).sky, defaults.sky);
});

test("the mascot follows the pointer unless it is switched off", () => {
  const { follow: _, ...old } = defaults.mas;
  assert.equal(clean({ mas: old }).mas.follow, true);
  assert.equal(clean({ mas: { ...old, follow: "no" } }).mas.follow, true);
  assert.equal(clean({ mas: { ...old, follow: false } }).mas.follow, false);
});

test("a synced copy without background colors leaves the local ones alone", () => {
  const local = clean({ mic: "desk", sky: { top: "#000000", bottom: "#5a5a5e" } });
  const { sky: _, ...old } = portable({ ...defaults, accent: "#80ded0" });
  const next = merge(local, old);
  assert.deepEqual(next.sky, local.sky);
  assert.equal(next.accent, "#80ded0");
  assert.equal(next.mic, "desk");
  // Merging again changes nothing, so syncing settles instead of looping.
  assert.deepEqual(merge(next, old), next);
  const sky = { top: "#ffffff", bottom: "#b4b4ba" };
  assert.deepEqual(merge(local, { ...old, sky }).sky, sky);
});
