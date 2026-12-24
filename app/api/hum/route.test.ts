import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "./route.ts";
import { WAV_RATE, toWav } from "../../../features/hum/wav.ts";
import { humCap, humRest } from "../../../shared/lib/server.ts";

const KEY = "test-access-key";
const SECRET = "test-access-secret";
const HOST = "identify-eu-west-1.acrcloud.com";
const SITE = "https://jubeline.test";
const ON = { ACRCLOUD_HOST: HOST, ACRCLOUD_ACCESS_KEY: KEY, ACRCLOUD_ACCESS_SECRET: SECRET };
const HUM = toWav([Int16Array.from({ length: 4 * WAV_RATE }, (_, i) => Math.round(Math.sin(i / 12) * 8000))]);
let ipN = 0;
const freshIp = () => `10.2.0.${++ipN}`;

function env(ctx: TestContext, vars: Record<string, string | undefined>) {
  const set = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
  const prev = Object.keys(vars).map((k) => [k, process.env[k]] as const);
  for (const [k, v] of Object.entries(vars)) set(k, v);
  ctx.after(() => prev.forEach(([k, v]) => set(k, v)));
}

const FOUND = { status: { code: 0, msg: "Success" }, metadata: { humming: [{ title: "Yellow", artists: [{ name: "Coldplay" }], score: "0.88", acrid: "raw-acrid" }] } };

/** A pretend ACRCloud. It also keeps everything that was logged. */
function acr(ctx: TestContext, reply: (init: RequestInit) => Response | Promise<Response> = () => Response.json(FOUND)) {
  const calls: { url: string; init: RequestInit }[] = [];
  const log: string[] = [];
  ctx.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init: RequestInit) => {
    calls.push({ url: String(input), init });
    return reply(init);
  });
  for (const kind of ["log", "warn", "error", "info"] as const) ctx.mock.method(console, kind, (...a: unknown[]) => void log.push(a.join(" ")));
  return { calls, log };
}

type Ask = { ip?: string; origin?: string | null; headers?: Record<string, string>; body?: BodyInit; signal?: AbortSignal };
const ask = ({ ip = freshIp(), origin = SITE, headers, body = HUM, signal }: Ask = {}) =>
  POST(
    new Request(`${SITE}/api/hum`, {
      method: "POST",
      headers: { "x-forwarded-for": ip, "content-type": "audio/wav", ...(origin ? { origin } : {}), ...headers },
      body,
      signal,
      ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
    } as RequestInit),
  );
const code = async (res: Response) => [res.status, (await res.json()).error];

test("hum search is off until all three settings are there, and then ACRCloud is never called", async (ctx) => {
  env(ctx, { ...ON, ACRCLOUD_ACCESS_SECRET: undefined });
  const { calls } = acr(ctx);
  assert.deepEqual(await GET().json(), { on: false });
  assert.deepEqual(await code(await ask()), [503, "off"]);
  process.env.ACRCLOUD_ACCESS_SECRET = SECRET;
  assert.deepEqual(await GET().json(), { on: true });
  process.env.ACRCLOUD_HOST = "evil.test";
  assert.deepEqual(await GET().json(), { on: false });
  assert.deepEqual(await code(await ask()), [503, "off"]);
  assert.equal(calls.length, 0);
});

test("a recording comes back as songs, sent once over HTTPS without following redirects", async (ctx) => {
  env(ctx, ON);
  const { calls, log } = acr(ctx);
  const res = await ask();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { songs: [{ title: "Yellow", artist: "Coldplay", match: "strong" }] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://${HOST}/v1/identify`);
  assert.equal(calls[0].init.redirect, "error");
  const sample = (calls[0].init.body as FormData).get("sample") as File;
  assert.deepEqual(new Uint8Array(await sample.arrayBuffer()), HUM);
  assert.deepEqual(log, []);
});

test("only pages of this site and the bundled apps may ask", async (ctx) => {
  env(ctx, ON);
  const { calls } = acr(ctx);
  for (const origin of ["https://evil.test", "null", null]) assert.deepEqual(await code(await ask({ origin })), [403, "origin"]);
  assert.equal(calls.length, 0);
  for (const origin of ["https://tauri.localhost", "https://localhost"]) assert.equal((await ask({ origin })).status, 200);
});

test("odd, long and silent recordings are refused before anything is counted or spent", async (ctx) => {
  env(ctx, ON);
  const { calls } = acr(ctx);
  const before = await humCap.remaining();
  assert.deepEqual(await code(await ask({ headers: { "content-type": "text/plain" } })), [415, "bad"]);
  assert.deepEqual(await code(await ask({ body: "not a recording" })), [400, "bad"]);
  assert.deepEqual(await code(await ask({ headers: { "content-length": "9000000" } })), [413, "long"]);
  let sent = 0;
  // No length given, and it never ends.
  const endless = new ReadableStream({ pull: (c) => (sent++, c.enqueue(new Uint8Array(50_000))) });
  assert.deepEqual(await code(await ask({ body: endless })), [413, "long"]);
  assert.ok(sent < 20);
  assert.deepEqual(await code(await ask({ body: toWav([new Int16Array(5 * WAV_RATE)]) })), [422, "quiet"]);
  assert.equal(calls.length, 0);
  assert.equal(await humCap.remaining(), before);
});

test("a guest gets 3 a day, also when a search fails, and 6 quick ones a minute are slowed down", async (ctx) => {
  env(ctx, ON);
  const { calls } = acr(ctx, () => new Response("", { status: 500 }));
  const ip = freshIp();
  for (let i = 0; i < 3; i++) assert.equal((await ask({ ip })).status, 502);
  for (let i = 0; i < 3; i++) assert.deepEqual(await code(await ask({ ip })), [429, "guest_cap"]);
  assert.deepEqual(await code(await ask({ ip })), [429, "rate"]);
  assert.equal(calls.length, 3); // never a second try
});

test("no match is an empty list, and ACRCloud's failures are plain errors", async (ctx) => {
  env(ctx, ON);
  let reply: () => Response = () => Response.json({ status: { code: 1001 } });
  acr(ctx, () => reply());
  assert.deepEqual(await (await ask()).json(), { songs: [] });
  reply = () => Response.json({ status: { code: 2004 } });
  assert.deepEqual(await code(await ask()), [422, "quiet"]);
  ctx.after(() => (humRest.until = 0));
  for (const n of [3003, 3015]) {
    reply = () => Response.json({ status: { code: n } });
    assert.deepEqual(await code(await ask()), [429, "limit"]);
    assert.ok(humRest.until > Date.now());
    reply = () => Response.json(FOUND);
    assert.deepEqual(await code(await ask()), [429, "limit"]);
    humRest.until = 0;
  }
});

test("no key, secret or word of ACRCloud reaches an answer or the log", async (ctx) => {
  env(ctx, ON);
  const leak = `leak ${KEY} ${SECRET}`;
  let reply: () => Response = () => new Response(leak);
  const { log } = acr(ctx, () => reply());
  const bad: (() => Response)[] = [
    reply,
    () => new Response(leak, { status: 500 }),
    () => Response.json({ status: { code: 3014, msg: leak } }),
    () => Response.json({ status: { code: leak } }),
    () => new Response("[" + " ".repeat(600_000) + "]"),
    () => new Response(null),
    () => { throw new Error(leak); },
  ];
  for (reply of bad) {
    const res = await ask();
    assert.equal(res.status, 502);
    const text = await res.text();
    assert.deepEqual(Object.keys(JSON.parse(text)), ["error", "message"]);
    for (const word of ["leak", KEY, SECRET, HOST]) assert.ok(!text.includes(word) && !log.join("\n").includes(word), word);
  }
  assert.ok(log.includes("[hum] ACRCloud failed code=3014"));
});

test("a slow ACRCloud is given up, and so is a listener who left", async (ctx) => {
  env(ctx, ON);
  const never = ({ signal }: RequestInit) =>
    new Promise<Response>((_, no) => {
      const stop = () => no(signal!.reason);
      // Like the real fetch: a signal that was aborted before counts too.
      if (signal!.aborted) stop();
      else signal!.addEventListener("abort", stop);
    });
  const { log } = acr(ctx, never);
  const soon = new AbortController();
  ctx.mock.method(AbortSignal, "timeout", () => (setTimeout(() => soon.abort(new DOMException("late", "TimeoutError")), 5), soon.signal));
  assert.deepEqual(await code(await ask()), [502, "error"]);
  assert.deepEqual(log, ["[hum] ACRCloud failed kind=TimeoutError"]);
  ctx.mock.method(AbortSignal, "timeout", () => new AbortController().signal);
  const left = new AbortController();
  setTimeout(() => left.abort(), 5);
  assert.deepEqual(await code(await ask({ signal: left.signal })), [502, "error"]);
  assert.equal(log.length, 1);
});

test("everyone together gets 50 a day", async (ctx) => {
  env(ctx, ON);
  const { calls } = acr(ctx);
  const left = await humCap.remaining();
  assert.ok(left > 0 && left < 50);
  for (let i = 0; i < left; i++) assert.equal((await ask()).status, 200);
  assert.deepEqual(await code(await ask()), [429, "cap"]);
  assert.equal(calls.length, left);
});
