import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { CALLBACK, EXPIRED, RETURN } from "./callback.ts";
import { UNPROVEN, hearPhone } from "./phone.ts";
import { LIFE, cancelSignIn, receiveLink, resumeSignIn, signInNow, startSignIn } from "./flow.ts";

/* Runs the real Supabase client against a stand-in for its server. */

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });

let calls: { auth_code: string; code_verifier: string }[] = [];
let reply: () => Response | Promise<Response>;

const session = (email: string) => ({
  access_token: `e30.${btoa(JSON.stringify({ exp: 4e9, sub: email }))}.x`,
  refresh_token: "r-" + email,
  token_type: "bearer",
  expires_in: 3600,
  user: { id: email, email, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const newClient = () =>
  createClient("https://project.example", "anon", {
    auth: { flowType: "pkce", storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (_url, init) => {
        calls.push(JSON.parse(String(init?.body)));
        return reply();
      },
    },
  });

const RETURN_PAGE = "https://site.example" + RETURN;

/** Starts a sign-in and returns the page it opened and the link that handoff.ts would answer it with. */
async function start(sb: ReturnType<typeof newClient>, provider: "google" | "github" = "google") {
  let page = "";
  await startSignIn(sb, provider, RETURN_PAGE, async (url) => void (page = url));
  const url = new URL(page);
  return { page: url, back: url.searchParams.get("redirect_to")!.replace(RETURN_PAGE, CALLBACK) };
}
const email = async (sb: ReturnType<typeof newClient>) => (await sb.auth.getSession()).data.session?.user.email;

beforeEach(() => {
  cancelSignIn();
  store.clear();
  calls = [];
  reply = () => json(session("new@example.com"));
});
test.after(() => cancelSignIn());

test("opens the provider's page and signs in with the code that comes back", async () => {
  const sb = newClient();
  const { page, back } = await start(sb, "github");
  assert.equal(page.origin + page.pathname, "https://project.example/auth/v1/authorize");
  assert.equal(page.searchParams.get("provider"), "github");
  assert.match(page.searchParams.get("redirect_to")!, /^https:\/\/site\.example\/auth\/return\/[0-9a-f]{32}$/);
  assert.match(back, /^com\.sayron123\.jubeline:\/\/login-callback\/[0-9a-f]{32}$/);
  assert.deepEqual(signInNow(), { step: "waiting", problem: "" });

  assert.equal(await receiveLink(sb, back + "?code=good"), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth_code, "good");
  assert.ok(calls[0].code_verifier);
  assert.equal(await email(sb), "new@example.com");
  assert.deepEqual(signInNow(), { step: "idle", problem: "" });
});

test("ignores a link nobody asked for", async () => {
  const sb = newClient();
  assert.equal(await receiveLink(sb, `${CALLBACK}/${"0".repeat(32)}?code=planted`), false);
  assert.equal(await receiveLink(sb, `${CALLBACK}/undefined?code=planted`), false);
  assert.equal(calls.length, 0);
});

test("a planted link does not end the sign-in that is waiting", async () => {
  const sb = newClient();
  const { back } = await start(sb);
  assert.equal(await receiveLink(sb, `${CALLBACK}/${"0".repeat(32)}?code=planted`), false);
  assert.equal(signInNow().step, "waiting");
  assert.equal(await receiveLink(sb, back + "?code=good"), true);
  assert.equal(await email(sb), "new@example.com");
});

test("picking again replaces the wrong pick and keeps the right one working", async () => {
  const sb = newClient();
  const wrong = await start(sb, "google");
  const right = await start(sb, "github");
  assert.equal(await receiveLink(sb, wrong.back + "?code=wrong"), false);
  assert.equal(calls.length, 0);
  assert.equal(await receiveLink(sb, right.back + "?code=good"), true);
  assert.equal(calls[0].auth_code, "good");
});

test("a link works once", async () => {
  const sb = newClient();
  const { back } = await start(sb);
  await receiveLink(sb, back + "?code=good");
  assert.equal(await receiveLink(sb, back + "?code=good"), false);
  assert.equal(calls.length, 1);
});

test("a cancelled sign-in stays cancelled", async () => {
  const sb = newClient();
  const { back } = await start(sb);
  cancelSignIn();
  assert.equal(await receiveLink(sb, back + "?code=late"), false);
  assert.equal(calls.length, 0);
});

test("denied, refused, expired and offline sign-ins keep the current account", async (t) => {
  const sb = newClient();
  await receiveLink(sb, (await start(sb)).back + "?code=first");
  reply = () => json(session("other@example.com"));

  await receiveLink(sb, (await start(sb)).back + "?error=access_denied");
  assert.equal(signInNow().problem, "Sign-in was cancelled in the browser.");

  reply = () => json({ error_code: "flow_state_expired", msg: "raw server text" }, 403);
  await receiveLink(sb, (await start(sb)).back + "?code=refused");
  assert.equal(signInNow().problem, EXPIRED);

  reply = () => Promise.reject(new TypeError("network"));
  await receiveLink(sb, (await start(sb)).back + "?code=offline");
  assert.match(signInNow().problem, /Check your connection/);

  const late = await start(sb);
  const now = Date.now();
  t.mock.method(Date, "now", () => now + LIFE + 1000);
  const before = calls.length;
  await receiveLink(sb, late.back + "?code=late");
  assert.equal(signInNow().problem, EXPIRED);
  assert.equal(calls.length, before);
  t.mock.restoreAll();

  assert.equal(await email(sb), "new@example.com");
});

test("the link can start the app: a new client finishes what the old one began", async () => {
  const { back } = await start(newClient());
  resumeSignIn();
  assert.equal(signInNow().step, "waiting");
  const sb = newClient();
  assert.equal(await receiveLink(sb, back + "?code=good"), true);
  assert.ok(calls[0].code_verifier);
  assert.equal(await email(sb), "new@example.com");
});

test("a failed exchange does not hide a newer sign-in", async () => {
  const sb = newClient();
  const first = await start(sb);
  let fail = (_: Response) => {};
  reply = () => new Promise((done) => (fail = done));
  const old = receiveLink(sb, first.back + "?code=slow");
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(signInNow().step, "finishing");
  await start(sb, "github");
  fail(json({ error_code: "bad_code_verifier", msg: "" }, 400));
  await old;
  assert.deepEqual(signInNow(), { step: "waiting", problem: "" });
});

test("the Android app signs in with the site's own address", async () => {
  const sb = newClient();
  let end = "";
  await startSignIn(sb, "google", RETURN_PAGE, async (url, back) => {
    assert.equal(new URL(url).searchParams.get("redirect_to"), back);
    end = back;
  });
  assert.match(end, /^https:\/\/site\.example\/auth\/return\/[0-9a-f]{32}$/);

  // Another app can send any link. None of these is the answer, and none ends the sign-in.
  for (const link of [`${RETURN_PAGE}/${"0".repeat(32)}?code=planted`, end.replace(RETURN_PAGE, CALLBACK) + "?code=planted", end])
    await hearPhone(sb, RETURN_PAGE, { link });
  assert.equal(signInNow().step, "waiting");
  assert.equal(calls.length, 0);

  await hearPhone(sb, RETURN_PAGE, { link: end + "?code=good" });
  assert.equal(calls[0].auth_code, "good");
  assert.ok(calls[0].code_verifier);
  assert.equal(await email(sb), "new@example.com");

  // Android can deliver the same link twice, or say that the tab closed after it.
  await hearPhone(sb, RETURN_PAGE, { link: end + "?code=good" });
  await hearPhone(sb, RETURN_PAGE, { end: "closed" });
  assert.equal(calls.length, 1);
  assert.deepEqual(signInNow(), { step: "idle", problem: "" });
});

test("closing the Android browser cancels quietly, and a failed check says why", async () => {
  const sb = newClient();
  const { back } = await start(sb);
  await hearPhone(sb, RETURN_PAGE, { end: "closed" });
  assert.deepEqual(signInNow(), { step: "idle", problem: "" });
  await hearPhone(sb, RETURN_PAGE, { link: back.replace(CALLBACK, RETURN_PAGE) + "?code=late" });
  assert.equal(calls.length, 0);

  await start(sb);
  await hearPhone(sb, RETURN_PAGE, { end: "unproven" });
  assert.deepEqual(signInNow(), { step: "idle", problem: UNPROVEN });
});

test("says so when the browser can't be opened", async () => {
  await startSignIn(newClient(), "google", RETURN_PAGE, () => Promise.reject(new Error("no browser")));
  assert.deepEqual(signInNow(), { step: "idle", problem: "Your browser could not be opened. Try again." });
});
