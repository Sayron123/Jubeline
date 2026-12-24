import test from "node:test";
import assert from "node:assert/strict";
import { answer, decide, mayPlay, onlyVideo, pressOf, seenOf, type Press, type Seen } from "./float.ts";

const PLACES: Seen[] = ["app", "float", "edge", "hidden"];
const PRESSES: Press[] = ["play", "pause", "prev", "next"];

test("a song goes on when the app turns into the floating window and back", () => {
  for (const seen of ["float", "app"] as const)
    assert.deepEqual(decide(seen, { sounding: true, held: false }), { step: "none", held: false });
});

test("wherever the video can't be seen, a song that plays or starts is paused", () => {
  for (const seen of PLACES)
    for (const held of [true, false]) {
      const { step } = decide(seen, { sounding: true, held });
      assert.equal(step === "pause", !mayPlay(seen), seen);
    }
});

test("after closing the window or turning the screen off, coming back starts nothing", () => {
  const closed = decide("hidden", { sounding: true, held: false });
  assert.deepEqual(closed, { step: "pause", held: false });
  assert.deepEqual(decide("app", { sounding: false, held: closed.held }), { step: "none", held: false });
});

test("a window pushed off the screen and back goes on, but only if that paused it", () => {
  const away = decide("edge", { sounding: true, held: false });
  assert.deepEqual(away, { step: "pause", held: true });
  assert.deepEqual(decide("edge", { sounding: true, held: true }), { step: "pause", held: true }, "still loading");
  assert.deepEqual(decide("float", { sounding: false, held: true }), { step: "resume", held: false });
  assert.deepEqual(decide("edge", { sounding: false, held: false }), { step: "none", held: false }, "paused by the person");
  assert.deepEqual(decide("hidden", { sounding: false, held: true }), { step: "none", held: false }, "closed from there");
});

test("a button works at once in sight, waits when it opens the app, and is ignored otherwise", () => {
  for (const what of PRESSES)
    for (const seen of PLACES)
      for (const open of [true, false]) {
        const did = answer({ what, open }, { seen, ready: true, sounding: false });
        assert.equal(did, mayPlay(seen) ? what : open ? "wait" : "ignore", `${what} ${seen} ${open}`);
      }
});

test("a button that started the app waits for the queue, and play never pauses", () => {
  assert.equal(answer({ what: "play", open: true }, { seen: "app", ready: false, sounding: false }), "wait");
  assert.equal(answer({ what: "play", open: true }, { seen: "app", ready: true, sounding: true }), "ignore");
  assert.equal(answer({ what: "pause", open: false }, { seen: "float", ready: true, sounding: true }), "pause");
});

test("only the floating window shows nothing but the video", () => {
  const phone = { width: 390, height: 780 };
  const small = { width: 242, height: 202 };
  assert.equal(onlyVideo("float", false, phone, true), true, "told before the window shrinks");
  assert.equal(onlyVideo("app", false, small, true), true, "shrunk before it is told");
  assert.equal(onlyVideo("app", true, phone, true), false, "opened again");
  assert.equal(onlyVideo("app", false, small, false), false, "no video to show");
  for (const was of [true, false]) assert.equal(onlyVideo("hidden", was, phone, true), was);
  // A small phone upright, held sideways with its keyboard open, and beside another app.
  for (const page of [{ width: 320, height: 200 }, { width: 640, height: 160 }, { width: 320, height: 250 }])
    assert.equal(onlyVideo("app", false, page, true), false);
});

test("anything the app would not send is ignored", () => {
  for (const raw of [null, undefined, {}, { at: "home" }, { what: "stop" }, "app"]) {
    assert.equal(seenOf(raw), null);
    assert.equal(pressOf(raw), null);
  }
  assert.equal(seenOf({ at: "edge" }), "edge");
  assert.deepEqual(pressOf({ what: "next", open: 1 }), { what: "next", open: false });
});
