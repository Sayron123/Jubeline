import { test } from "node:test";
import assert from "node:assert/strict";
import { dropList, editList } from "./folder.ts";
import { mergePlaylists } from "./merge.ts";
import {
  encode,
  hasRoom,
  isPhoto,
  isPicture,
  packPictures,
  PICTURE_MAX,
  PICTURES_MAX,
  putPictures,
  setPicture,
  square,
  unpackPictures,
} from "./picture.ts";
import type { Plist } from "@/shared/lib/types";

const pic = (body = "AAAA") => "data:image/webp;base64," + body;
const pl = (id: string, more: Partial<Plist> = {}): Plist => ({ id, name: id, tracks: [], updatedAt: 1, ...more });
const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

test("only a small WebP or JPEG data URL is a picture", () => {
  for (const ok of [pic(), pic("AB+/"), pic("AAA="), "data:image/jpeg;base64,/9j/4AA="]) assert.ok(isPicture(ok), ok);
  const bad = [
    undefined,
    null,
    7,
    {},
    "",
    pic(""),
    pic("AA AA"),
    pic("AAAA\n"),
    pic('AAAA" onerror="x'),
    "data:image/svg+xml;base64,AAAA",
    "data:image/png;base64,AAAA",
    "data:text/html;base64,AAAA",
    "data:image/webp,AAAA",
    "data:image/webp;charset=x;base64,AAAA",
    "https://example.com/a.webp",
    "javascript:alert(1)",
    " " + pic(),
  ];
  for (const no of bad) assert.equal(isPicture(no), false, String(no));
  const room = PICTURE_MAX - pic("").length;
  assert.ok(isPicture(pic("A".repeat(room))));
  assert.equal(isPicture(pic("A".repeat(room + 1))), false);
});

test("a file is judged by how it starts, so SVG never passes", () => {
  const pad = [0, 0, 0, 0, 0, 0, 0, 0];
  assert.ok(isPhoto(bytes([0xff, 0xd8, 0xff, 0xe0], pad)));
  assert.ok(isPhoto(bytes([0x89], "PNG\r\n", [0x1a], "\n", pad)));
  assert.ok(isPhoto(bytes("GIF89a", pad)));
  assert.ok(isPhoto(bytes("RIFF", [1, 2, 3, 4], "WEBP")));
  assert.ok(isPhoto(bytes([0, 0, 0, 28], "ftypavif")));
  assert.ok(isPhoto(bytes([0, 0, 0, 28], "ftypheic")));
  for (const no of ['<svg xmlns="http://www.w3.org/2000/svg">', '<?xml version="1.0"?><svg/>', "\n\n  <svg width='1'>", "RIFF1234WAVE", "%PDF-1.7 pad", ""])
    assert.equal(isPhoto(bytes(no)), false, no);
  assert.equal(isPhoto(bytes([0, 0, 0, 28], "ftypmp42")), false);
  assert.equal(isPhoto(bytes([0xff, 0xd8, 0xff])), false);
});

test("the middle square is used, at 256 pixels or its own size", () => {
  assert.deepEqual(square(4000, 3000), { x: 500, y: 0, side: 3000, px: 256 });
  assert.deepEqual(square(1080, 2400), { x: 0, y: 660, side: 1080, px: 256 });
  assert.deepEqual(square(100, 100), { x: 0, y: 0, side: 100, px: 100 });
});

test("a picture is written smaller until it fits, and as JPEG where WebP is missing", () => {
  const tried: string[] = [];
  const got = encode((type, quality) => {
    tried.push(`${type} ${quality}`);
    if (type === "image/webp") return "data:image/png;base64,AAAA"; // what Safari answers
    return `data:${type};base64,` + "A".repeat(quality > 0.6 ? PICTURE_MAX : 400);
  });
  assert.equal(got, "data:image/jpeg;base64," + "A".repeat(400));
  assert.equal(tried.at(-1), "image/jpeg 0.5");
  assert.equal(encode((type) => `data:${type};base64,` + "A".repeat(PICTURE_MAX)), null);
});

test("a picture changes without touching the playlist's own stamp, and its stamp always goes up", () => {
  const all = setPicture([pl("a", { pictureAt: 500 }), pl("b")], "a", pic(), 100);
  assert.deepEqual(all, [pl("a", { picture: pic(), pictureAt: 501 }), pl("b")]);
  assert.deepEqual(setPicture(all, "a", undefined, 900)[0], pl("a", { picture: undefined, pictureAt: 900 }));
  const gone = [pl("a", { deleted: true })];
  assert.deepEqual(setPicture(gone, "a", pic()), gone);
});

test("a playlist keeps its picture, whichever copy of its songs wins", () => {
  const mine = pl("a", { picture: pic(), pictureAt: 5 });
  // A newer copy from an app that knows nothing about pictures.
  const [older] = mergePlaylists([mine], [pl("a", { name: "Renamed", updatedAt: 9 })]);
  assert.deepEqual(older, pl("a", { name: "Renamed", updatedAt: 9, picture: pic(), pictureAt: 5 }));
  // The same age, as after a sync before the database had pictures.
  assert.equal(mergePlaylists([mine], [pl("a")])[0].picture, pic());
  const [newer] = mergePlaylists(editList([mine], "a", () => ({ name: "Mine" }), 20), [pl("a", { updatedAt: 9 })]);
  assert.equal(newer.name, "Mine");
  assert.equal(newer.picture, pic());
});

test("the later of two pictures wins, and so does a later removal", () => {
  const all = [pl("a", { picture: pic("AAAA"), pictureAt: 5 }), pl("b")];
  assert.equal(putPictures(all, [{ id: "a", at: 9, picture: pic("BBBB") }])[0].picture, pic("BBBB"));
  assert.equal(putPictures(all, [{ id: "a", at: 9 }])[0].picture, undefined);
  assert.equal(putPictures(all, [{ id: "a", at: 9 }])[0].pictureAt, 9);
  assert.equal(putPictures(all, [{ id: "a", at: 5, picture: pic("BBBB") }, { id: "x", at: 9 }]), all);
  const removed = setPicture(all, "a", undefined, 20);
  assert.equal(putPictures(removed, [{ id: "a", at: 9, picture: pic("BBBB") }]), removed);
});

test("a deleted playlist loses its picture, also when an older app deleted it", () => {
  const all = [pl("a", { picture: pic(), pictureAt: 5 })];
  const [here] = dropList(all, "a", 7);
  assert.equal(here.picture, undefined);
  assert.equal(here.pictureAt, 7);
  const [there] = mergePlaylists(all, [pl("a", { deleted: true, updatedAt: 9 })], 30);
  assert.equal(there.picture, undefined);
  assert.equal(there.pictureAt, 30);
  // It is stamped once, not on every sync.
  assert.equal(mergePlaylists([there], [pl("a", { deleted: true, updatedAt: 9 })], 99)[0].pictureAt, 30);
  // The server can have a picture that this device has not loaded yet.
  assert.equal(dropList([pl("b")], "b", 7)[0].pictureAt, 7);
});

test("a playlist edited after another device deleted it keeps its picture", () => {
  const all = [pl("a", { picture: pic(), pictureAt: 5, updatedAt: 40 })];
  const [alive] = mergePlaylists(all, [pl("a", { deleted: true, updatedAt: 30 })], 50);
  assert.equal(alive.deleted, undefined);
  assert.deepEqual([alive.picture, alive.pictureAt], [pic(), 50]);
  assert.equal(putPictures([alive], [{ id: "a", at: 30 }])[0].picture, pic());
});

test("a picture is refused when storage is full, and allowed when it is only blocked", (ctx) => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  ctx.after(() => (prev ? Object.defineProperty(globalThis, "localStorage", prev) : Reflect.deleteProperty(globalThis, "localStorage")));
  const failing = (name: string) => ({ setItem: () => { throw new DOMException("no", name); }, removeItem: () => {} });
  for (const [name, room] of [["QuotaExceededError", false], ["SecurityError", true]] as const) {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: failing(name) });
    assert.equal(hasRoom([pl("a")], "a", pic()), room, name);
  }
});

test("pictures are saved apart from the playlists and put back", () => {
  const all = [pl("a", { picture: pic(), pictureAt: 5 }), pl("b", { picture: undefined, pictureAt: 6 }), pl("c")];
  assert.deepEqual(unpackPictures([pl("a"), pl("b"), pl("c")], packPictures(all)), all);
});

test("malformed saved pictures are skipped", () => {
  const all = [pl("a"), pl("toString")];
  const odd = [null, "", "null", "[]", "7", "{", '{"a":null}', '{"a":{"at":"5"}}', '{"a":{"at":-1}}'];
  for (const raw of odd) assert.deepEqual(unpackPictures(all, raw), all, String(raw));
  assert.deepEqual(unpackPictures(all, JSON.stringify({ a: { at: 5, src: "https://example.com/x.webp" } })), all);
});

test("pictures stop at their share of the storage, newest first", () => {
  const big = pic("A".repeat(PICTURE_MAX - pic("").length));
  const fit = Math.floor(PICTURES_MAX / PICTURE_MAX);
  const all = Array.from({ length: fit + 3 }, (_, i) => pl("p" + i, { picture: big, pictureAt: i + 1 }));
  const saved = unpackPictures(all.map((p) => pl(p.id)), packPictures(all));
  assert.equal(saved.filter((p) => p.picture).length, fit);
  assert.ok(saved.at(-1)!.picture);
  // Without its stamp, so that the next sync brings it back.
  assert.equal(saved[0].pictureAt, undefined);
  const full = all.slice(0, fit);
  assert.equal(hasRoom([...full, pl("new")], "new", big), false);
  assert.ok(hasRoom(full, "p0", big));
});
