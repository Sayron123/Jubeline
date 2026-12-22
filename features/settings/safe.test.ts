import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "./cfg.ts";
import { moveOf, penguMove, shownMove } from "../mas/prefs.ts";
import { MIN_INTENSITY, actions, assign, clean, conflict, merge, portable, readPress, safeUrl } from "./safe.ts";

test("reject duplicate shortcuts and invalid keys", () => {
  assert.equal(conflict(defaults.keys, "play", "n"), "next");
  assert.equal(conflict(defaults.keys, "play", " "), undefined);
  assert.deepEqual(clean({ keys: { ...defaults.keys, mute: "n" } }).keys, defaults.keys);
  assert.deepEqual(clean({ keys: { ...defaults.keys, mute: "escape" } }).keys, defaults.keys);
  assert.equal(clean({ keys: { ...defaults.keys, mute: "x" } }).keys.mute, "x");
});

const press = (key: string, more = {}) =>
  readPress({ key, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, repeat: false, ...more });

test("one bad saved key no longer resets the others", () => {
  const keys = { ...defaults.keys, play: "k", next: "l", mute: "escape" };
  assert.deepEqual(clean({ keys }).keys, { ...keys, mute: "m" });
  // The first action keeps a key saved twice. The other gets its default, or a free key when that is taken.
  assert.deepEqual(clean({ keys: { ...defaults.keys, next: "x", prev: "x" } }).keys, { ...defaults.keys, next: "x" });
  const moved = clean({ keys: { ...defaults.keys, play: "m", mute: "m" } }).keys;
  assert.equal(moved.play, "m");
  assert.equal(new Set(Object.values(moved)).size, actions.length);
  for (const raw of [null, undefined, "n", 7, [], {}, { play: 4 }]) assert.deepEqual(clean({ keys: raw }).keys, defaults.keys);
});

test("every key the old dropdown offered still loads, in a stable order", () => {
  for (const key of [" ", "arrowleft", "arrowright", ..."abcdefghijklmoqtuvwxyz0123456789,./-=[]"]) {
    const keys = clean({ keys: { ...defaults.keys, play: key, mute: defaults.keys.mute === key ? "n" : "m", next: "n" } }).keys;
    assert.equal(keys.play, key);
    assert.deepEqual(Object.keys(keys), actions);
    assert.deepEqual(clean({ keys }).keys, keys);
  }
});

test("a pressed key is recorded the way the player reads it", () => {
  assert.deepEqual(press("N"), { do: "set", key: "n" });
  assert.deepEqual(press(" "), { do: "set", key: " " });
  assert.deepEqual(press("ArrowLeft"), { do: "set", key: "arrowleft" });
  for (const key of [";", "?", "ñ", "7"]) {
    assert.deepEqual(press(key), { do: "set", key });
    assert.equal(clean({ keys: { ...defaults.keys, play: key } }).keys.play, key);
  }
});

test("keys the browser or system needs are refused with a reason", () => {
  for (const key of ["F5", "Enter", "Home", "PageDown", "Backspace", "Delete", "MediaPlayPause", "AudioVolumeUp", "Dead", "constructor"]) {
    const hit = press(key);
    assert.ok(hit.do === "refuse" && hit.why.length > 20, key);
  }
  for (const mod of ["ctrlKey", "altKey", "metaKey"]) assert.equal(press("w", { [mod]: true }).do, "refuse");
  assert.equal(press("a", { isComposing: true }).do, "refuse");
  assert.deepEqual(press("F5"), { do: "refuse", why: "Your browser or system uses F5. Press another key." });
});

test("Escape cancels, Tab leaves, and modifiers or held keys do nothing", () => {
  assert.equal(press("Escape").do, "cancel");
  assert.equal(press("Tab").do, "leave");
  for (const key of ["Shift", "Control", "Alt", "Meta", "CapsLock"]) assert.equal(press(key).do, "wait");
  assert.equal(press("Enter", { repeat: true }).do, "wait");
});

test("replacing a used key swaps the two, so both actions keep one", () => {
  const keys = assign(defaults.keys, "play", "n");
  assert.deepEqual(keys, { ...defaults.keys, play: "n", next: " " });
  assert.deepEqual(clean({ keys }).keys, keys);
  assert.deepEqual(assign(defaults.keys, "play", "x"), { ...defaults.keys, play: "x" });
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

test("the chosen mascot animation keeps known ids and falls back to idle", () => {
  const { move: _, ...old } = defaults.mas;
  assert.equal(defaults.mas.move, "idle");
  // Settings saved before the choice existed, or synced from an older app.
  assert.equal(clean({ mas: old }).mas.move, "idle");
  assert.equal(merge(defaults, { mas: old }).mas.move, "idle");
  for (const id of ["happy", "jump", "working", "breathe", "sway", "hop", "tilt", "still"])
    assert.equal(clean({ mas: { ...old, move: id } }).mas.move, id);
  for (const bad of ["dance", "", 3, null, {}, "Happy"]) assert.equal(clean({ mas: { ...old, move: bad } }).mas.move, "idle");
});

test("an animation a character does not have is not played, and the choice is kept", () => {
  assert.equal(moveOf("kit", "wave"), "wave");
  assert.equal(moveOf("moon", "sway"), undefined);
  assert.equal(moveOf("pengu", "sway"), "sway");
  assert.equal(moveOf("pengu", "wave"), undefined);
  assert.equal(moveOf("pengu", "idle"), undefined);
  assert.equal(shownMove("pengu", "wave"), "idle");
  assert.equal(shownMove("kit", "sway"), "idle");
  assert.equal(shownMove("pengu", "tilt"), "tilt");
  assert.equal(moveOf("puff", "wave"), undefined);
  assert.equal(moveOf("some-rive-file", "hop"), undefined);
  assert.equal(clean({ mas: { ...defaults.mas, skin: "puff", move: "wave" } }).mas.move, "wave");
});

test("Pengu moves by default, and the picker keeps him calm in the other states", () => {
  assert.equal(penguMove("idle", "idle"), "breathe");
  assert.equal(penguMove("listening", "idle"), "sway");
  assert.equal(penguMove("idle", "wave"), "breathe"); // another character's choice
  assert.equal(penguMove("listening", "hop"), "hop");
  for (const state of ["thinking", "speaking", "resting"] as const) {
    assert.equal(penguMove(state, "idle"), "breathe");
    assert.equal(penguMove(state, "hop"), "breathe");
    assert.equal(penguMove(state, "still"), undefined);
  }
  assert.equal(penguMove("listening", "still"), undefined);
});
