import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { EMPTY, load, save } from "../player/lib/storage.ts";
import { addPast, rawPast } from "../queue/past.ts";
import { cancelSwitch, choosing, clearLocal, finishSwitch, readMark, startSwitch } from "./switch.ts";

class Memory {
  data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, val: string) => void this.data.set(key, val);
  removeItem = (key: string) => void this.data.delete(key);
}
let local: Memory;
beforeEach(() => {
  local = new Memory();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: local });
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: new Memory() });
});

const part = (val: object) => Buffer.from(JSON.stringify(val)).toString("base64url");
/** A made-up session. `sid` changes on each sign-in and `n` on each token refresh. */
function session(id: string, sid: string, n = 0) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access_token = `${part({ alg: "HS256" })}.${part({ sub: id, session_id: sid, exp, n })}.c2ln`;
  const user = { id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" };
  return { access_token, refresh_token: "r-" + sid, token_type: "bearer" as const, expires_in: 3600, expires_at: exp, user };
}
const track = { id: "abc", title: "Song", channel: "Artist", thumb: "" };
const library = (name: string) => ({ ...EMPTY, playlists: [{ id: name, name, tracks: [track] }] });

/** Two accounts and a guest, each with data on this device. */
function seed() {
  save(library("old list"), "old");
  save(library("other list"), "other");
  save(library("guest list"));
  for (const id of ["old", "new", "other"]) local.setItem("jubeline:settings:" + id, id);
}

test("signing out removes the account's past searches, also when its library has to stay", () => {
  for (const id of ["old", "other"]) addPast("halo", id);
  clearLocal("old", false);
  assert.deepEqual([rawPast("old"), rawPast("other")], [null, '["halo"]']);
});

test("starting and cancelling a switch removes nothing", () => {
  seed();
  const before = new Map(local.data);
  const ses = session("old", "s1");
  assert.ok(startSwitch(ses, true));
  assert.ok(choosing(readMark(), ses));
  assert.deepEqual(local.data, before);
  cancelSwitch();
  assert.equal(readMark(), null);
  assert.equal(choosing(readMark(), ses), false);
  assert.deepEqual(local.data, before);
  assert.equal(finishSwitch("new"), null);
  assert.deepEqual(local.data, before);
});

test("a refreshed token is still the same session, and any new sign-in ends the choice", () => {
  startSwitch(session("old", "s1"), true);
  assert.equal(choosing(readMark(), session("old", "s1", 1)), true);
  assert.equal(choosing(readMark(), session("old", "s2")), false);
  assert.equal(choosing(readMark(), session("new", "s3")), false);
  assert.equal(choosing(readMark(), null), false);
  assert.equal(choosing("not json", session("old", "s1")), false);
});

test("a new account clears only the old account's local data", () => {
  seed();
  const ses = session("old", "s1");
  startSwitch(ses, true);
  assert.equal(finishSwitch("new"), ses.access_token);
  assert.equal(readMark(), null);
  assert.deepEqual([...local.data.keys()].sort(), [
    "jubeline:settings:new",
    "jubeline:settings:other",
    "jubeline:v1",
    "jubeline:v1:other",
  ]);
});

test("the old library never shows up in the new account", () => {
  for (const uploaded of [true, false]) {
    save(library("old list"), "old");
    startSwitch(session("old", "s1"), uploaded);
    finishSwitch("new");
    assert.deepEqual(load("new"), EMPTY);
    // Changes that were not uploaded wait under the old account's own key.
    assert.deepEqual(load("old"), uploaded ? EMPTY : library("old list"));
  }
});

test("a library saved in the old format goes back to its owner, not to the new account", () => {
  local.setItem("jubeline:sync-owner", "old");
  local.setItem("jubeline:v1", JSON.stringify(library("old list")));
  startSwitch(session("old", "s1"), false);
  finishSwitch("new");
  assert.deepEqual(load("new"), EMPTY);
  assert.deepEqual(load("old"), library("old list"));
});

test("changes made after the upload are kept", () => {
  save(library("old list"), "old");
  startSwitch(session("old", "s1"), true);
  save(library("edited after going back"), "old");
  finishSwitch("new");
  assert.deepEqual(load("old"), library("edited after going back"));
});

test("signing in to the same account again changes nothing", () => {
  seed();
  const before = new Map(local.data);
  startSwitch(session("old", "s1"), true);
  finishSwitch("old");
  assert.deepEqual(local.data, before);
});

test("logging out clears that account and leaves the rest", () => {
  seed();
  clearLocal("old", false);
  assert.deepEqual(load("old"), library("old list"));
  assert.equal(local.getItem("jubeline:settings:old"), null);
  clearLocal("old", true);
  assert.equal(local.getItem("jubeline:v1:old"), null);
  assert.deepEqual(load("other"), library("other list"));
});

test("the switch does not start when storage is blocked", () => {
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError");
    },
  });
  assert.equal(startSwitch(session("old", "s1"), true), false);
  assert.equal(readMark(), null);
});

/** The rest relies on supabase-js keeping the old session. These fail if an update changes that. */
test("a wrong password or a lost connection keeps the old session, and a good one replaces it", async () => {
  const old = session("old", "s1");
  local.setItem("sb", JSON.stringify(old));
  let reply = () => Response.json({ error_code: "invalid_credentials", msg: "Invalid login credentials" }, { status: 400 });
  const sb = createClient("https://auth.invalid", "test-public", {
    auth: { storage: local, storageKey: "sb", autoRefreshToken: false },
    global: { fetch: async () => reply() },
    realtime: { transport: class {} as never },
  });
  const now = async () => (await sb.auth.getSession()).data.session;
  const signIn = () => sb.auth.signInWithPassword({ email: "new@example.test", password: "test-password" });
  startSwitch(old, true);

  assert.ok((await signIn()).error);
  assert.ok(choosing(readMark(), await now()));

  reply = () => {
    throw new TypeError("fetch failed");
  };
  assert.ok((await signIn()).error);
  assert.ok(choosing(readMark(), await now()));

  reply = () => Response.json(session("new", "s2"));
  assert.equal((await signIn()).error, null);
  assert.equal((await now())?.user.id, "new");
  assert.equal(choosing(readMark(), await now()), false);
});

test("an account's pictures leave with its library, and a picture changed after the upload keeps both", () => {
  const picture = "data:image/webp;base64,AAAA";
  const marvel = (at: number) => ({ ...EMPTY, playlists: [{ id: "p", name: "Marvel", tracks: [track], picture, pictureAt: at }] });
  const key = "jubeline:pictures:old";
  save(marvel(5), "old");
  startSwitch(session("old", "s1"), true);
  finishSwitch("new");
  assert.equal(local.getItem(key), null);

  save(marvel(6), "old");
  startSwitch(session("old", "s2"), true);
  save(marvel(7), "old");
  finishSwitch("new");
  assert.deepEqual(load("old"), marvel(7));
});
