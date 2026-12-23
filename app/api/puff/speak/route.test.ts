import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "./route.ts";
import { geminiRest, voiceCap, voiceRest } from "../../../../shared/lib/server.ts";

const KEY = "test-shared-key-0000";
const OWN = "own-key-1234567890";
const SITE = "https://jubeline.test";
const ON = { PUFF_VOICE: "1", GEMINI_API_KEY: KEY, PUFF_VOICE_MODEL: undefined };
let ipN = 0;
const freshIp = () => `10.1.0.${++ipN}`;

/** Sets env for one test and puts it back after. */
function env(ctx: TestContext, vars: Record<string, string | undefined>) {
  const set = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
  const prev = Object.keys(vars).map((k) => [k, process.env[k]] as const);
  for (const [k, v] of Object.entries(vars)) set(k, v);
  ctx.after(() => prev.forEach(([k, v]) => set(k, v)));
}

const event = (o: unknown) => `event: x\r\ndata: ${JSON.stringify(o)}\r\n\r\n`;
const audio = (bytes: Uint8Array) =>
  event({ event_type: "step.delta", index: 0, delta: { type: "audio", data: Buffer.from(bytes).toString("base64") } });
const SOUND = event({ event_type: "interaction.created" }) + audio(Uint8Array.of(1, 2, 3, 4)) + audio(Uint8Array.of(5, 6));

/** A fake Google. `reply` decides each answer. */
function google(ctx: TestContext, reply: () => Response = () => new Response(SOUND + event({ event_type: "interaction.completed" }) + "data: [DONE]\n\n")) {
  const calls: { url: string; key: string | null; body: any; signal: AbortSignal }[] = [];
  ctx.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, opts: RequestInit) => {
    const req = new Request(input, opts);
    calls.push({ url: req.url, key: req.headers.get("x-goog-api-key"), body: await req.json(), signal: opts.signal! });
    return reply();
  });
  return calls;
}

type Ask = { ip?: string; origin?: string | null; headers?: Record<string, string>; body?: unknown; url?: string };
const ask = ({ ip = freshIp(), origin = SITE, headers, body = { text: "Playing Yellow.", voice: "natural:Sulafat" }, url = `${SITE}/api/puff/speak` }: Ask = {}) =>
  POST(
    new Request(url, {
      method: "POST",
      headers: { "x-forwarded-for": ip, "content-type": "application/json", ...(origin ? { origin } : {}), ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const code = async (res: Response) => [res.status, (await res.json()).error];

test("natural voices are off unless PUFF_VOICE is 1, and then Google is never called", async (ctx) => {
  env(ctx, { ...ON, PUFF_VOICE: undefined });
  const calls = google(ctx);
  assert.deepEqual(await code(await ask()), [403, "off"]);
  assert.equal(calls.length, 0);
  assert.deepEqual(await GET().json(), { on: false });
  process.env.PUFF_VOICE = "1";
  assert.deepEqual(await GET().json(), { on: true });
  delete process.env.GEMINI_API_KEY;
  assert.deepEqual(await GET().json(), { on: false });
  assert.deepEqual(await code(await ask()), [503, "no_key"]);
});

test("a reply comes back as plain sound, and Google is told not to store it", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx);
  const res = await ask({ body: { text: " Playing <laugh>\n Yellow. ", voice: "natural:Puck", tone: "playful" } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/l16;rate=24000;channels=1");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2, 3, 4, 5, 6]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(calls[0].key, KEY);
  assert.deepEqual(calls[0].body, {
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "user_input",
        content: [
          { type: "text", text: "Playing laugh Yellow.", annotations: [{ type: "speech_metadata", style: "cheerful and playful" }] },
        ],
      },
    ],
    response_format: { type: "audio", mime_type: "audio/l16", sample_rate: 24000 },
    generation_config: { speech_config: [{ voice: "Puck" }], max_output_tokens: 1000 },
    stream: true,
    store: false,
  });
});

test("only pages of this site and the bundled apps may ask", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx);
  assert.deepEqual(await code(await ask({ origin: "https://evil.test" })), [403, "origin"]);
  assert.deepEqual(await code(await ask({ origin: null })), [403, "origin"]);
  assert.equal(calls.length, 0);
  assert.equal((await ask({ origin: "https://tauri.localhost" })).status, 200);
  assert.equal((await ask({ origin: "https://localhost" })).status, 200);
});

test("too long, empty and odd requests are refused before anything is spent", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx);
  const before = await voiceCap.remaining();
  const voice = "natural:Sulafat";
  assert.deepEqual(await code(await ask({ body: { text: "a".repeat(281), voice } })), [413, "long"]);
  assert.deepEqual(await code(await ask({ body: { text: "a", voice, extra: "b".repeat(5000) }, headers: { "content-length": "5050" } })), [413, "long"]);
  for (const body of ["not json", "null", "[]", { voice }, { text: "Hi" }, { text: "  ", voice }, { text: "...", voice }, { text: 5, voice }, { text: "Hi", voice: "Sulafat" }, { text: "Hi", voice: "natural:voice_custom" }, { text: "Hi", voice: ["natural:Puck"] }])
    assert.deepEqual(await code(await ask({ body })), [400, "bad"], JSON.stringify(body));
  assert.equal(calls.length, 0);
  assert.equal(await voiceCap.remaining(), before);
  assert.equal((await ask({ body: { text: "a".repeat(280), voice, tone: "constructor" } })).status, 200);
  assert.equal(calls[0].body.input[0].content[0].annotations[0].style, "warm and friendly");
});

test("a guest gets 10 a day, and 12 quick ones a minute are slowed down", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx);
  const ip = freshIp();
  for (let i = 0; i < 10; i++) assert.equal((await ask({ ip })).status, 200);
  assert.deepEqual(await code(await ask({ ip })), [429, "user_cap"]);
  assert.deepEqual(await code(await ask({ ip })), [429, "user_cap"]);
  assert.deepEqual(await code(await ask({ ip })), [429, "rate"]);
  assert.equal(calls.length, 10);
  assert.equal((await ask()).status, 200); // someone else is not affected
});

test("a personal key works with voices off, needs HTTPS, and leaves the shared limits alone", async (ctx) => {
  env(ctx, { ...ON, PUFF_VOICE: undefined, GEMINI_API_KEY: undefined });
  const calls = google(ctx);
  const before = await voiceCap.remaining();
  const headers = { "x-gemini-key": OWN };
  assert.equal((await ask({ headers, url: "http://jubeline.test/api/puff/speak", origin: "http://jubeline.test" })).status, 400);
  assert.equal((await ask({ headers: { "x-gemini-key": "short" } })).status, 400);
  assert.equal(calls.length, 0);
  const ip = freshIp();
  for (let i = 0; i < 12; i++) assert.equal((await ask({ headers, ip })).status, 200);
  assert.ok(calls.every((c) => c.key === OWN));
  assert.equal(await voiceCap.remaining(), before);
});

test("Google failing gives a plain error, without its words or the key", async (ctx) => {
  env(ctx, ON);
  const secret = `secret detail ${KEY}`;
  let reply: () => Response = () => new Response(secret, { status: 500 });
  google(ctx, () => reply());
  const bad: (() => Response)[] = [
    reply,
    () => new Response(event({ event_type: "error", error: { message: secret } })),
    () => new Response(event({ event_type: "step.delta", delta: { type: "text", text: secret } })),
    () => new Response(""),
    () => Response.json({ steps: [] }),
    () => { throw new Error(secret); },
  ];
  for (reply of bad) {
    const res = await ask();
    assert.equal(res.status, 502);
    const text = await res.text();
    assert.equal(JSON.parse(text).error, "error");
    assert.ok(!text.includes("secret") && !text.includes(KEY));
  }
});

test("sound that breaks off ends early, and Google can't send more than was asked for", async (ctx) => {
  env(ctx, ON);
  let reply = () => new Response(SOUND + event({ event_type: "error" }) + audio(Uint8Array.of(9, 9)));
  google(ctx, () => reply());
  assert.equal((await (await ask()).arrayBuffer()).byteLength, 6);
  const big = audio(new Uint8Array(1_000_000));
  reply = () => new Response(big + big + big + big);
  assert.equal((await (await ask()).arrayBuffer()).byteLength, 2_000_000);
});

test("a listener who leaves stops Google too", async (ctx) => {
  env(ctx, ON);
  let cancelled = false;
  google(ctx, () => new Response(new ReadableStream({
    pull: (c) => c.enqueue(new TextEncoder().encode(audio(new Uint8Array(100)))),
    cancel: () => void (cancelled = true),
  })));
  const res = await ask();
  await res.body!.cancel();
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(cancelled);
});

test("a 429 from Google rests shared voices for a minute, but not typed chat or a personal key", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx, () => new Response("{}", { status: 429 }));
  ctx.after(() => (voiceRest.until = 0));
  assert.deepEqual(await code(await ask({ headers: { "x-gemini-key": OWN } })), [429, "limit"]);
  assert.equal(voiceRest.until, 0);
  assert.deepEqual(await code(await ask()), [429, "limit"]);
  assert.ok(voiceRest.until > Date.now());
  assert.equal(geminiRest.until, 0);
  assert.deepEqual(await code(await ask()), [429, "limit"]);
  assert.equal(calls.length, 2); // the third never reached Google
});

test("everyone together gets 100 a day", async (ctx) => {
  env(ctx, ON);
  const calls = google(ctx);
  const left = await voiceCap.remaining();
  assert.ok(left > 0 && left < 100);
  for (let i = 0; i < left; i++) assert.equal((await ask()).status, 200);
  assert.deepEqual(await code(await ask()), [429, "cap"]);
  assert.equal(calls.length, left);
});
