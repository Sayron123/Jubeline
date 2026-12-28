import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "./cfg.ts";
import { readFileSync } from "node:fs";
import { PENGU_COLUMNS, PENGU_LOOK, PENGU_MOVES, PENGU_STATE, SPRITES, follows, lookKey, moveOf, penguAnim, shownMove } from "../mas/prefs.ts";
import { OLD_START, PRESETS } from "../../shared/lib/sky.ts";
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

test("keys saved before full screen had one keep their place, and full screen gets a free key", () => {
  const { full, ...old } = defaults.keys;
  assert.equal(full, "f");
  assert.deepEqual(clean({ keys: old }).keys, defaults.keys);
  const moved = clean({ keys: { ...old, mute: "f" } }).keys;
  assert.equal(moved.mute, "f");
  assert.ok(moved.full && moved.full !== "f");
  assert.equal(new Set(Object.values(moved)).size, actions.length);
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
  assert.deepEqual(cfg.sky, { top: "#80ded0", bottom: OLD_START.sky.bottom });
  assert.equal(cfg.thm, "light");
  assert.deepEqual(clean({ accent: defaults.accent }).sky, defaults.sky);
});

test("only somebody who never changed the old violet colors gets the new start", () => {
  const colors = (raw: object) => (({ accent, sky }) => ({ accent, sky }))(clean({ ...defaults, ...raw }));
  const start = { accent: defaults.accent, sky: defaults.sky };
  assert.deepEqual(colors(OLD_START), start);
  assert.deepEqual(colors({ accent: OLD_START.accent, sky: undefined }), start);
  assert.equal(clean({ ...defaults, ...OLD_START, glass: 10, thm: "light" }).glass, 10);
  const violet = PRESETS.find((p) => p.name === "Violet")!;
  for (const picked of [
    { accent: "#88cdff", sky: OLD_START.sky },
    { accent: OLD_START.accent, sky: { top: "#000000", bottom: "#5a5a5e" } },
    { accent: OLD_START.accent, sky: { top: violet.top, bottom: violet.bottom } },
    { accent: defaults.accent, sky: OLD_START.sky },
  ])
    assert.deepEqual(colors(picked), picked);
  // An older app on another device may sync the old start.
  assert.deepEqual(merge(clean({}), { ...portable(defaults), ...OLD_START }).sky, defaults.sky);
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
  for (const id of ["happy", "jump", "working", "chill", "guitar", "walk", "sunshine"])
    assert.equal(clean({ mas: { ...old, move: id } }).mas.move, id);
  for (const bad of ["dance", "", 3, null, {}, "Happy"]) assert.equal(clean({ mas: { ...old, move: bad } }).mas.move, "idle");
});

test("an animation a character does not have is not played, and the choice is kept", () => {
  assert.equal(moveOf("kit", "wave"), "wave");
  assert.equal(moveOf("moon", "guitar"), undefined);
  assert.equal(moveOf("pengu", "guitar"), "guitar");
  assert.equal(moveOf("pengu", "wave"), undefined);
  assert.equal(moveOf("pengu", "idle"), undefined);
  assert.equal(shownMove("pengu", "wave"), "idle");
  assert.equal(shownMove("kit", "guitar"), "idle");
  assert.equal(shownMove("pengu", "walk"), "walk");
  // Ids from the CSS Pengu that was never released.
  for (const old of ["still", "breathe", "sway", "hop", "tilt"]) assert.equal(clean({ mas: { ...defaults.mas, move: old } }).mas.move, "idle");
  assert.equal(moveOf("puff", "wave"), undefined);
  assert.equal(moveOf("some-rive-file", "hop"), undefined);
  assert.equal(clean({ mas: { ...defaults.mas, skin: "puff", move: "wave" } }).mas.move, "wave");
});

test("Pengu does what the state says, unless a choice is made while idle or listening", () => {
  const states = { idle: "idle", listening: "guitar", speaking: "sunshine", thinking: "pillow", resting: "sleep" } as const;
  for (const [state, anim] of Object.entries(states)) assert.equal(penguAnim(state as keyof typeof states, "idle"), anim);
  assert.equal(penguAnim("idle", "wave"), "idle"); // another character's choice
  assert.equal(penguAnim("idle", "walk"), "walk");
  assert.equal(penguAnim("listening", "walk"), "walk");
  for (const state of ["speaking", "thinking", "resting"] as const) assert.equal(penguAnim(state, "walk"), states[state]);
});

/** Width and height of a WebP file, read from its header. */
function size(file: Buffer) {
  const kind = file.toString("latin1", 12, 16);
  if (kind === "VP8X") return [1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)];
  if (kind === "VP8L") {
    const bits = file.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
}

test("pengu.json matches the files, and every picker choice has an animation", () => {
  const dir = new URL("../../public/mascots/pengu/", import.meta.url);
  const json = JSON.parse(readFileSync(new URL("pengu.json", dir), "utf8"));
  assert.equal(json.frameWidth, json.frameHeight);
  assert.equal(json.columns, PENGU_COLUMNS);
  const sheet = (file: string, frames: number) => {
    const [w, h] = size(readFileSync(new URL(file, dir)));
    assert.equal(w, json.columns * json.frameWidth, file);
    assert.equal(h, Math.ceil(frames / json.columns) * json.frameHeight, file);
  };
  for (const m of PENGU_MOVES) {
    const info = json.animations[m.id];
    assert.ok(info, m.id);
    assert.equal(info.file, m.id + ".webp");
    assert.equal(info.frames, m.frames);
    assert.equal(info.ms, m.ms);
    sheet(info.file, info.frames);
  }
  assert.equal(Object.keys(json.animations).length, PENGU_MOVES.length);
  assert.equal(json.look.frames, PENGU_LOOK);
  sheet(json.look.file, json.look.frames);
  // The picker's pictures: one square per choice, in order.
  const [pw, ph] = size(readFileSync(new URL("picker.webp", dir)));
  assert.equal(pw, PENGU_MOVES.length * ph);
  for (const anim of Object.values(PENGU_STATE)) assert.ok(json.animations[anim], anim);
});

test("a phone starts on Sprites whatever the computer uses, and keeps its own choice", () => {
  const { phoneLook: _, ...old } = defaults.mas; // saved before phones had a choice
  const mas = clean({ mas: { ...old, look: "smooth" } }).mas;
  assert.equal(mas[lookKey(true)], "sprites");
  assert.equal(mas[lookKey(false)], "smooth");
  const picked = clean({ mas: { ...mas, [lookKey(true)]: "smooth", look: "sprites" } }).mas;
  assert.equal(picked[lookKey(true)], "smooth");
  assert.equal(picked[lookKey(false)], "sprites");
  assert.equal(clean({ mas: { ...old, phoneLook: "fast" } }).mas.phoneLook, "sprites");
});

test("a phone's mascot never follows, and the choice stays saved for a computer", () => {
  const { mas } = clean({ mas: { ...defaults.mas, follow: true } });
  assert.equal(follows(mas, true), false);
  assert.equal(follows(mas, false), true);
  assert.equal(follows({ ...mas, follow: false }, false), false);
});

test("every smooth animation is a small file of its own, at most 5 MB decoded", () => {
  const read = (path: string) => readFileSync(new URL("../../public/mascots/" + path, import.meta.url));
  const sheet = JSON.parse(read("puff/puff.json").toString());
  const counts = new Map(Object.values(sheet.animations as Record<string, { row: number; durationsMs: number[] }>).map((a) => [a.row, a.durationsMs.length]));
  for (const dir of Object.values(SPRITES)) {
    const { steps, rows } = JSON.parse(read(dir + "/smooth.json").toString());
    for (const row of rows)
      for (const name of [sheet.smooth.file, sheet.smooth.withoutHeadphones]) {
        const file = `${dir}/${name.replace("{row}", row)}`;
        const [w, h] = size(read(file));
        assert.deepEqual([w, h], [counts.get(row)! * steps * sheet.frameWidth, sheet.frameHeight], file);
        assert.ok(w * h * 4 <= 5.2e6, file);
      }
  }
});
