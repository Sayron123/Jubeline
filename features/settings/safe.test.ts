import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "./cfg.ts";
import { clean, conflict, portable, safeUrl } from "./safe.ts";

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
