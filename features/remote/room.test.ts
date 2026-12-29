import test from "node:test";
import assert from "node:assert/strict";
import { playerDesk } from "./desk.ts";
import { readRoom, type Want } from "./players.ts";
import { buildState, parseCmd, type RemoteCmd } from "./protocol.ts";
import { ASK_MS, phoneRoom } from "./room.ts";
import { codeOnScreen } from "./shown.ts";
import { HEARS, NO_LINK, type OpenWire, type Seen, type Side } from "./wire.ts";

const track = (title: string) => ({ id: "dQw4w9WgXcQ", title, channel: "Chan", thumb: "" });
const playing = (title: string) => buildState({ playing: true, queue: [track(title)], current: 0, time: 1, duration: 9, volume: 50, shuffle: false, repeat: "off" });

/** One channel in memory. Like Supabase's, it gives every message to everyone who listens for that event. */
function channel() {
  type End = { key: string; side: Side; hear?: (event: string, payload: unknown) => void; sync: () => void; tick?: () => void };
  const ends = new Set<End>();
  const presence: Record<string, object[]> = {};
  const banned = new Set<Side>();
  let n = 0;
  const sync = () => [...ends].forEach((end) => end.sync());
  const post = (from: string, event: string, payload: object) => {
    const copy = JSON.parse(JSON.stringify(payload));
    for (const end of ends) if (end.key !== from && HEARS[end.side].includes(event)) end.hear?.(event, copy);
  };
  const open: OpenWire = ({ side, about = {}, hear, tick }) => {
    let seen: Seen = NO_LINK;
    let shown = about;
    const watchers = new Set<() => void>();
    const show = () => {
      if (side !== "watch" && seen.key) presence[seen.key] = [shown];
      sync();
    };
    return {
      get: () => seen,
      send: (event, payload) => post(seen.key, event, payload),
      tell: (next) => {
        shown = next;
        show();
      },
      subscribe(changed) {
        watchers.add(changed);
        const end: End = {
          key: `${side}-${++n}`,
          side,
          hear,
          tick,
          sync: () => {
            seen = { ...seen, ...readRoom(presence), met: true };
            watchers.forEach((tell) => tell());
          },
        };
        if (banned.has(side)) {
          seen = { ...NO_LINK, link: "refused" };
          changed();
          return () => {};
        }
        seen = { ...NO_LINK, link: "on", key: end.key };
        ends.add(end);
        show();
        return () => {
          ends.delete(end);
          delete presence[end.key];
          seen = NO_LINK;
          sync();
        };
      },
    };
  };
  return { open, banned, post, presence, sync, tick: () => [...ends].forEach((end) => end.tick?.()), join: (end: End) => ends.add(end) };
}
type Channel = ReturnType<typeof channel>;

function newPc(ch: Channel, name: string, code = "") {
  const ran: RemoteCmd[] = [];
  const shown = codeOnScreen();
  if (code) shown.show({ code, expiresAt: 0, owner: "o" });
  const desk = playerDesk(ch.open, { owner: "o", me: { dev: name.toLowerCase().padEnd(8, "0"), name }, state: () => playing(name), run: (c) => ran.push(c), code: shown.code, onPhoneUsedCode: shown.phoneConnected });
  const stop = desk.subscribe(() => {});
  return { ran, stop, desk, shown, step: () => shown.get()?.step };
}

/** A v0.2.0 player: obeys every `cmd`, tells everyone `state`, and announces only its role. */
function oldPc(ch: Channel, name: string) {
  const ran: RemoteCmd[] = [];
  const key = `pc-old${name.toLowerCase()}`;
  ch.presence[key] = [{ role: "pc" }];
  const say = () => ch.post(key, "state", playing(name));
  ch.join({
    key,
    side: "pc",
    hear(event, payload) {
      const cmd = event === "cmd" ? parseCmd(payload) : null;
      if (cmd && cmd.t !== "hello") ran.push(cmd);
      if (cmd) say();
    },
    sync: () => {},
    tick: say,
  });
  ch.sync();
  return { ran };
}

function phone(ch: Channel, opts: Partial<{ guest: boolean; want: Want; code: string; now: () => number }> = {}) {
  const kept: Want[] = [];
  let timesClosed = 0;
  const room = phoneRoom(ch.open, { owner: "o", guest: false, want: null, code: "", keep: (w) => kept.push(w), onChannelClosed: () => timesClosed++, ...opts });
  const stop = room.subscribe(() => {});
  return { room, kept, stop, timesClosed: () => timesClosed, song: () => room.get().state?.track?.title };
}

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("two PCs: nothing is controlled until one is picked, and then only that one", async () => {
  const ch = channel();
  const a = newPc(ch, "Alpha");
  const b = newPc(ch, "Beta");
  const p = phone(ch);
  assert.equal(p.room.get().choice.is, "pick");
  p.room.send({ t: "toggle" });
  assert.deepEqual([a.ran, b.ran], [[], []]);

  p.room.pick(p.room.get().offers.find((x) => x.name === "Beta")!);
  p.room.send({ t: "next" });
  ch.tick();
  await later(10);
  assert.deepEqual([a.ran, b.ran], [[], [{ t: "next" }]]);
  assert.equal(p.song(), "Beta");
  assert.equal(p.kept.at(-1)?.dev, "beta0000");

  ch.post("pc-1", "now", { ...playing("Alpha"), from: "pc-1" });
  assert.equal(p.song(), "Beta", "another PC's state never mixes in");
});

test("each phone controls its own PC", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha");
  const b = newPc(ch, "Beta");
  const [p, q] = [phone(ch), phone(ch)];
  p.room.pick(p.room.get().offers[0]);
  q.room.pick(q.room.get().offers[1]);
  ch.tick();
  assert.deepEqual([p.song(), q.song()], ["Alpha", "Beta"]);
  p.room.send({ t: "prev" });
  assert.deepEqual([a.ran.length, b.ran.length], [1, 0]);
});

test("the phone follows its PC through a reload but not to another PC", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha");
  const p = phone(ch);
  assert.equal(p.room.get().choice.is, "player");
  const b = newPc(ch, "Beta");
  a.stop();
  assert.equal(p.room.get().choice.is, "gone");
  assert.equal(p.song(), undefined);
  p.room.send({ t: "toggle" });
  assert.equal(b.ran.length, 0);
  const again = newPc(ch, "Alpha");
  p.room.send({ t: "toggle" });
  assert.deepEqual([again.ran.length, b.ran.length], [1, 0]);
});

test("after its phones are removed, a PC with a new address no longer obeys one that is still connected", () => {
  const ch = channel();
  const before = newPc(ch, "Alpha", "AAAA1111");
  const removed = phone(ch, { guest: true, code: "AAAA1111" });
  const own = phone(ch);
  removed.room.send({ t: "toggle" });
  assert.equal(before.ran.length, 1);

  before.stop();
  const after = newPc(ch, "Renewed");
  ch.tick();
  removed.room.send({ t: "next" });
  ch.post("x", "do", { t: "next", to: "pc-1" });
  assert.deepEqual([before.ran.length, after.ran.length], [1, 0]);
  assert.equal(removed.room.get().choice.is, "gone");
  assert.deepEqual(removed.room.get().offers, []);
  assert.equal(removed.song(), undefined, "it doesn't see what plays either");

  own.room.pick(own.room.get().offers[0]);
  own.room.send({ t: "next" });
  assert.equal(after.ran.length, 1, "the account's own phone can choose the PC again");
});

test("after a code, the PC that made it is chosen, also when others are open", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha", "AAAA1111");
  const b = newPc(ch, "Beta", "BBBB2222");
  const p = phone(ch, { guest: true, code: "BBBB2222" });
  p.room.send({ t: "toggle" });
  assert.deepEqual([a.ran.length, b.ran.length], [0, 1]);
  assert.deepEqual(p.room.get().offers, []);
});

test("nobody can answer for a code they don't have, and a guest is then told to get a new one", () => {
  const ch = channel();
  let clock = 1000;
  newPc(ch, "Alpha", "AAAA1111");
  newPc(ch, "Beta");
  const p = phone(ch, { guest: true, code: "CCCC3333", now: () => clock });
  ch.post("pc-1", "mine", { from: "pc-1", code: "AAAA1111" });
  ch.post("x", "mine", { from: "pc-404", code: "CCCC3333" });
  assert.equal(p.room.get().choice.is, "ask");
  clock += ASK_MS;
  ch.tick();
  assert.equal(p.room.get().choice.is, "code");
  assert.deepEqual(p.room.get().offers, []);
});

test("a new phone and one old PC work together", () => {
  const ch = channel();
  const a = oldPc(ch, "A");
  const p = phone(ch, { guest: true, code: "AAAA1111" });
  p.room.send({ t: "toggle" });
  ch.tick();
  assert.equal(a.ran.length, 1);
  assert.equal(p.song(), "A");
  assert.deepEqual(p.kept, [], "it can't be recognised next time");
});

test("an old PC never obeys what is meant for a new one, nor the other way round", () => {
  const ch = channel();
  const a = oldPc(ch, "A");
  const b = newPc(ch, "Beta");
  const p = phone(ch);
  p.room.pick(p.room.get().offers.find((x) => x.name === "Beta")!);
  p.room.send({ t: "toggle" });
  ch.tick();
  assert.deepEqual([a.ran.length, b.ran.length], [0, 1]);
  assert.equal(p.song(), "Beta");

  p.room.change();
  assert.equal(p.room.get().choice.is, "pick");
  p.room.pick(p.room.get().offers.find((x) => !x.dev)!);
  p.room.send({ t: "toggle" });
  ch.tick();
  assert.deepEqual([a.ran.length, b.ran.length], [1, 1]);
  assert.equal(p.song(), "A");
  oldPc(ch, "C");
  assert.equal(p.room.get().choice.is, "old");
  p.room.send({ t: "toggle" });
  assert.equal(a.ran.length, 1);
});

test("an old phone controls a new PC only while it is the only player", async () => {
  const ch = channel();
  const heard: unknown[] = [];
  ch.presence["phone-old"] = [{ role: "phone" }];
  ch.join({ key: "phone-old", side: "phone", hear: (event, s) => event === "state" && heard.push(s), sync: () => {} });
  const a = newPc(ch, "Alpha");
  ch.post("phone-old", "cmd", { t: "toggle" });
  ch.tick();
  assert.equal(a.ran.length, 1);
  assert.ok(heard.length > 0);

  const b = newPc(ch, "Beta");
  heard.length = 0;
  ch.post("phone-old", "cmd", { t: "toggle" });
  ch.tick();
  await later(260);
  assert.deepEqual([a.ran.length, b.ran.length, heard.length], [1, 0, 0]);
});

test("a phone that only watches is invisible and gets no music state", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha");
  const watch = ch.open({ owner: "o", side: "watch" });
  watch.subscribe(() => {});
  assert.deepEqual(watch.get().players.map((p) => p.name), ["Alpha"]);
  assert.deepEqual(a.desk.get().phones, []);
});

test("broken messages are ignored", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha", "AAAA1111");
  const p = phone(ch);
  for (const event of ["cmd", "do", "who", "now", "state", "mine"])
    for (const junk of [null, 1, "x", [], {}, { t: "toggle", to: 5 }, { from: {}, code: [] }]) ch.post("x", event, junk as object);
  assert.equal(a.ran.filter((c) => c.t !== "toggle").length, 0);
  assert.equal(p.song(), "Alpha");
});

test("the PC puts a code away when a phone used it, however many phones it had", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha", "AAAA1111");
  const paired = phone(ch, { guest: true, want: { key: "pc-1", dev: "alpha000" } });
  phone(ch);
  assert.equal(a.step(), "open", "a phone that didn't use the code leaves it on screen");
  paired.stop();
  phone(ch, { guest: true, code: "AAAA1111" });
  assert.equal(a.step(), "phoneConnected");
});

test("with two PCs open, only the one whose code was used puts it away", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha", "AAAA1111");
  const b = newPc(ch, "Beta", "BBBB2222");
  phone(ch, { guest: true, code: "BBBB2222" });
  assert.deepEqual([a.step(), b.step()], ["open", "phoneConnected"]);
});

test("a message with a wrong or no code changes nothing on the PC", () => {
  const ch = channel();
  const a = newPc(ch, "Alpha", "AAAA1111");
  const b = newPc(ch, "Beta");
  for (const code of ["", "BBBB2222", null, 5, {}, "AAAA111"]) ch.post("x", "who", { code });
  assert.deepEqual([a.step(), b.step(), a.ran.length], ["open", undefined, 0]);
});

test("a used code never comes back on screen", () => {
  const { show, dismiss, usedInDatabase, phoneConnected, get } = codeOnScreen();
  const step = () => get()?.step;
  show({ code: "AAAA1111", expiresAt: 0, owner: "o" });
  usedInDatabase("AAAA1111");
  assert.equal(step(), "usedInDatabase", "used by a phone that hasn't reached this player");
  phoneConnected("AAAA1111");
  usedInDatabase("AAAA1111");
  dismiss("AAAA1111");
  assert.equal(step(), "phoneConnected");
  show({ code: "BBBB2222", expiresAt: 0, owner: "o" });
  phoneConnected("AAAA1111");
  usedInDatabase("AAAA1111");
  assert.equal(step(), "open", "an older code says nothing about this one");
  dismiss("BBBB2222");
  phoneConnected("BBBB2222");
  assert.equal(step(), "phoneConnected", "a phone that scanned it just before Cancel still connects");
});

test("the phone hears that its PC's channel is closed to it, but not while it can join", () => {
  const ch = channel();
  newPc(ch, "Alpha");
  const p = phone(ch);
  assert.equal(p.timesClosed(), 0);
  p.stop();
  ch.banned.add("phone");
  const q = phone(ch);
  assert.ok(q.timesClosed() > 0);
  assert.equal(q.room.get().choice.is, "none");
});
