import test from "node:test";
import assert from "node:assert/strict";
import { mayAsk } from "./ask.ts";
import { offer, readManifest, readNotes } from "./manifest.ts";
import { describe, updater, type Port } from "./updater.ts";

const text = (version: unknown, android?: unknown) => JSON.stringify({ version, platforms: {}, android });

test("Android is offered only a higher version code", () => {
  assert.equal(offer(text("1.10.0", { code: 12 }), 11)?.version, "1.10.0");
  assert.equal(offer(text("1.10.0", { code: 12 }), 12), null);
  assert.equal(offer(text("1.10.0", { code: 9 }), 10), null); // by number, not as text
  assert.equal(offer(text("1.10.0"), 1), null); // this release has no Android app
});

test("a broken manifest is an error, never an update", () => {
  for (const bad of ["", "<html>", "null", "[]", text(undefined, { code: 2 }), text("1.0<b>", { code: 2 }), text("1.0.0", {}),
    text("1.0.0", null), text("1.0.0", { code: "9" }), text("1.0.0", { code: 0 }), text("1.0.0", { code: 1.5 })])
    assert.throws(() => readManifest(bad), bad);
});

test("what is new is a short plain list, and a release without one still updates", () => {
  assert.deepEqual(readNotes("- One\n\n* Two \r\nThree"), ["One", "Two", "Three"]);
  assert.deepEqual([readNotes("a\n".repeat(50)).length, readNotes("a".repeat(500))[0].length], [6, 160]);
  for (const none of [undefined, null, 5, "", " \n"]) assert.deepEqual(readNotes(none), []);
  assert.deepEqual(offer(JSON.stringify({ version: "1.1.0", notes: "One\nTwo", android: { code: 2 } }), 1), { version: "1.1.0", notes: ["One", "Two"] });
});

/** An app at 1.0.0 whose native side answers as told. */
function app(port: Partial<Port>, closed = "", at = 0) {
  let saved = closed;
  const store = updater(
    { current: async () => "1.0.0", check: async () => ({ version: "1.1.0", notes: ["Pictures"] }), install: async () => {}, ...port },
    { get: () => saved, set: (answer) => (saved = answer) },
    () => at,
  );
  return { store, saved: () => saved, step: () => store.get().step };
}
const settle = () => new Promise((done) => setImmediate(done));
const fail = (word: unknown) => () => Promise.reject(word);

test("the first watcher starts one quiet check, and nothing is installed", async () => {
  let checks = 0;
  let installs = 0;
  const { store } = app({ check: async () => (checks++, { version: "1.1.0", notes: ["Pictures"] }), install: async () => void installs++ });
  store.subscribe(() => {})();
  store.subscribe(() => {});
  await settle();
  assert.deepEqual(store.get(), { current: "1.0.0", next: "1.1.0", notes: ["Pictures"], step: "ready", percent: 0, closed: "" });
  assert.deepEqual([checks, installs], [1, 0]);
});

test("a quiet check says nothing when it fails or finds nothing, and a pressed one does", async () => {
  for (const [check, step] of [[fail("offline"), "offline"], [fail("failed"), "failed"], [fail("off"), "off"], [async () => null, "latest"]] as const) {
    const { store, step: now } = app({ check });
    store.subscribe(() => {});
    await settle();
    assert.equal(now(), "idle");
    await store.check();
    assert.equal(now(), step);
  }
});

test("a download shows its progress and can't be started twice", async () => {
  let runs = 0;
  let tell: (at: number | "confirm") => void = () => {};
  let stop: (why: Error) => void = () => {};
  const { store, step } = app({ install: (t) => (runs++, (tell = t), new Promise((_, no) => (stop = no))) });
  await store.install(); // nothing found yet
  assert.equal(runs, 0);
  await store.check();
  void store.install();
  void store.install();
  void store.check();
  tell(42);
  assert.deepEqual([runs, step(), store.get().percent], [1, "loading", 42]);
  assert.equal(describe(store.get()).button, undefined);
  tell("confirm");
  assert.equal(step(), "confirm");
  // Android's question was closed: press Update again. The first try no longer counts.
  const first = stop;
  void store.install();
  first(new Error("failed"));
  await settle();
  assert.deepEqual([runs, step()], [2, "loading"]);
  stop(new Error("cancelled"));
  await settle();
  assert.equal(step(), "ready");
});

test("each way an install can stop has its own words and a way on", async () => {
  const seen = new Set<string>();
  for (const [word, step, button] of [["offline", "offline", "Try again"], ["bad", "bad", "Check for updates"],
    ["allow", "allow", "Open settings"], ["blocked", "blocked", "Try again"], ["Something else", "failed", "Try again"]]) {
    const { store, step: now } = app({ install: fail(word) });
    await store.check();
    await store.install();
    assert.equal(now(), step);
    const { text, button: shown } = describe(store.get());
    assert.equal(shown?.[0], button);
    seen.add(text);
  }
  assert.equal(seen.size, 5);
});

test("after Android's permission is given, the update still waits for a press", async () => {
  let ok = false;
  let runs = 0;
  const { store, step } = app({ install: () => (runs++, Promise.reject("allow")), allow: async () => ok });
  await store.check();
  await store.install();
  await store.allow();
  assert.equal(step(), "allow");
  ok = true;
  await store.allow();
  assert.deepEqual([step(), runs], ["ready", 1]);
});

const DAY = 24 * 60 * 60 * 1000;
/** Opens the app at a time and says whether it asks about the version. */
async function asks(saved: string, at: number, version = "1.1.0") {
  const { store } = app({ check: async () => ({ version, notes: [] }) }, saved, at);
  await store.check();
  return store.get().closed !== store.get().next;
}

test("Not now asks once more, a day later at the earliest", async () => {
  const first = app({}, "", 1000);
  await first.store.check();
  first.store.close();
  assert.equal(first.store.get().closed, "1.1.0");
  assert.equal(await asks(first.saved(), 1000 + DAY - 1), false);
  assert.equal(await asks(first.saved(), 1000 + DAY), true);
  const second = app({}, first.saved(), 1000 + DAY);
  await second.store.check();
  second.store.close();
  assert.equal(await asks(second.saved(), 1000 + 400 * DAY), false);
});

test("a newer version is asked about at once", async () => {
  const { store, saved } = app({}, "", 1000);
  await store.check();
  store.close();
  assert.equal(await asks(saved(), 1001, "1.2.0"), true);
});

test("the version an older app saved still counts, as one Not now", async () => {
  const now = 1_800_000_000_000;
  assert.equal(await asks("1.1.0", now), true);
  assert.equal(await asks("1.0.5", now), true);
  const old = app({}, "1.1.0", now);
  await old.store.check();
  old.store.close();
  assert.equal(await asks(old.saved(), now + 400 * DAY), false);
});

test("the pop-up opens only when nothing is in its way", () => {
  const clear = { video: false, intro: false, popup: false, mini: false, voice: false };
  assert.equal(mayAsk(clear), true);
  for (const thing of Object.keys(clear)) assert.equal(mayAsk({ ...clear, [thing]: true }), false, thing);
});
