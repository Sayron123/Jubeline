import test from "node:test";
import assert from "node:assert/strict";
import { alone, choose, cleanName, offered, OLD_NAME, readRoom, toAsk, type Player } from "./players.ts";

const pc = (n: number, dev = `device${n}${n}${n}`): Player => ({ key: `pc-${n}`, dev, name: dev ? `PC ${n}` : OLD_NAME });
const old = (n: number) => pc(n, "");
const wants = ({ key, dev }: Player) => ({ key, dev });
const base = { want: null, guest: false, asking: false };

test("reads who is there and leaves out what is broken", () => {
  const room = readRoom({
    "pc-a": [{ presence_ref: "1", role: "pc", dev: "0123456789abcdef", name: "Windows app" }],
    "pc-b": [{ role: "pc" }],
    "pc-c": "junk",
    "PC-D": [{ dev: "0123456789abcdef", name: "x" }],
    "phone-a": [{ role: "phone" }],
    "phone-b": [{ role: "phone", to: "" }],
    "phone-c": [{ role: "phone", to: "pc-old" }, { role: "phone", to: "pc-a" }],
    "phone-d": [{ role: "phone", to: "<img>" }],
    "watch-a": [{}],
  });
  assert.deepEqual(room.players.map((p) => [p.key, p.name]), [["pc-a", "Windows app"], ["pc-b", OLD_NAME], ["pc-c", OLD_NAME]]);
  assert.deepEqual(room.phones, [
    { key: "phone-a", to: "", old: true },
    { key: "phone-b", to: "", old: false },
    { key: "phone-c", to: "pc-a", old: false },
    { key: "phone-d", to: "", old: false },
  ]);
  for (const junk of [null, undefined, 1, "x", []]) assert.deepEqual(readRoom(junk), { players: [], phones: [] });
});

test("names are short, plain and never empty", () => {
  assert.equal(cleanName("  My\n PC\u202e\u0000 "), "My PC");
  assert.equal(cleanName("x".repeat(500)).length, 40);
  assert.equal(cleanName("<b>x</b>"), "<b>x</b>", "shown as text, so markup needs no change");
  for (const raw of ["", "\u200b", 7, null, {}]) assert.equal(cleanName(raw), "PC");
});

test("the list has a limit, and equal names can be told apart", () => {
  const meta = (dev: string) => [{ dev, name: "Windows app" }];
  const two = readRoom({ "pc-ab12": meta("aaaaaaaa"), "pc-cd34": meta("bbbbbbbb") }).players;
  assert.deepEqual(two.map((p) => p.name), ["Windows app · AB1", "Windows app · CD3"]);
  const many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`pc-${i}`, meta("aaaaaaaa")]));
  assert.equal(readRoom(many).players.length, 20);
});

test("one player is chosen, several are asked about", () => {
  assert.deepEqual(choose({ ...base, players: [] }), { is: "none" });
  assert.deepEqual(choose({ ...base, players: [pc(1)] }), { is: "player", player: pc(1) });
  assert.deepEqual(choose({ ...base, players: [pc(1), pc(2)] }), { is: "pick" });
});

test("a phone stays with its PC and never moves to another by itself", () => {
  const want = wants(pc(1));
  assert.deepEqual(choose({ ...base, want, players: [pc(1), pc(2)] }), { is: "player", player: pc(1) });
  assert.equal(choose({ ...base, want, players: [pc(2)] }).is, "gone");
  assert.equal(choose({ ...base, want, players: [] }).is, "none");
  const reloaded = { ...pc(1), key: "pc-9" };
  assert.deepEqual(choose({ ...base, want, players: [reloaded, pc(2)] }), { is: "player", player: reloaded });
  assert.equal(choose({ ...base, want, players: [reloaded, { ...reloaded, key: "pc-8" }] }).is, "pick", "two windows on that PC");
});

test("an old player works alone and is refused when it can't be told apart", () => {
  assert.deepEqual(choose({ ...base, players: [old(1)] }), { is: "player", player: old(1) });
  assert.equal(choose({ ...base, players: [old(1), old(2)] }).is, "old");
  assert.equal(choose({ ...base, want: wants(old(1)), players: [old(1), old(2)] }).is, "old", "another old one arrived");
  const mixed = [old(1), pc(2)];
  assert.deepEqual(choose({ ...base, want: wants(old(1)), players: mixed }), { is: "player", player: old(1) });
  assert.deepEqual(offered([old(1), old(3), pc(2)], { is: "pick" }, null, false), [pc(2)]);
});

test("a phone let in by a code is never offered the account's other PCs", () => {
  const guest = { ...base, guest: true };
  assert.equal(choose({ ...guest, players: [pc(1), pc(2)] }).is, "code");
  assert.equal(choose({ ...guest, players: [pc(1), pc(2)], asking: true }).is, "ask");
  assert.equal(choose({ ...guest, players: [pc(2)], asking: true }).is, "ask", "one PC may still be the wrong one");
  assert.equal(choose({ ...guest, players: [old(1)], asking: true }).is, "player", "an old PC can't answer");
  assert.equal(choose({ ...guest, players: [old(1), pc(2)] }).is, "old");
  const gone = choose({ ...guest, want: wants(pc(1)), players: [pc(2), pc(3)] });
  assert.equal(gone.is, "gone");
  for (const choice of [gone, { is: "code" }, { is: "pick" }] as const)
    assert.deepEqual(offered([pc(2), pc(3)], choice, wants(pc(1)), true), []);
});

test("the pop-up asks once about each PC it knows", () => {
  assert.deepEqual(toAsk([pc(1), pc(2)], []), [pc(1), pc(2)]);
  assert.deepEqual(toAsk([{ ...pc(1), key: "pc-new" }, pc(2)], [pc(1).dev]), [pc(2)], "also after that PC reloads");
  assert.deepEqual(toAsk([old(1)], []), [], "an old entry can be a phone's player, so it is not called a PC");
});

test("a player knows when it is the only one", () => {
  assert.equal(alone([pc(1)], "pc-1"), true);
  assert.equal(alone([pc(1), pc(2)], "pc-1"), false);
  assert.equal(alone([pc(2)], "pc-1"), false);
  assert.equal(alone([], ""), false);
});
