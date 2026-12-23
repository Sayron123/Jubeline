import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";

// Read when the limiter is built, so it is set before the route is loaded.
process.env.PUFF_RPM = "60";
const { POST } = await import("./route.ts");
const { geminiRest, geminiRpm } = await import("../../../shared/lib/server.ts");
const { resetBreaker } = await import("../../../shared/lib/store.ts");

const SENTENCE = "Hello, can you play um End of the World by Doomsday?";
const KEY = "test-shared-key-0000";
let ipN = 0;

const ok = (...parts: object[]) => () => Response.json({ candidates: [{ content: { parts } }] });
const fails = (status: number) => () => Response.json({ error: { message: "secret detail" } }, { status });
const throws = (name: string) => () => {
  throw new DOMException("secret detail", name);
};
const call = (name: string, args: object) => ({ functionCall: { name, args } });

/**
 * Stands in for Gemini, YouTube and the shared store. Gemini answers from `script`, one step per
 * attempt. Daily units are counted by cap name; log lines are collected instead of printed.
 */
function world(ctx: TestContext, script: (() => Response)[]) {
  const before = { ...process.env };
  process.env.GEMINI_API_KEY = KEY;
  process.env.YOUTUBE_API_KEY = "test-youtube-key-0000";
  process.env.SUPABASE_URL = "https://store.test";
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  resetBreaker();
  geminiRest.until = 0;
  ctx.after(() => {
    process.env = before;
    geminiRest.until = 0;
  });

  const state = { gemini: 0, units: new Map<string, number>(), logs: [] as string[] };
  ctx.mock.method(console, "error", (line: string) => state.logs.push(line));
  ctx.mock.method(globalThis, "fetch", async (input: string | URL, opts: RequestInit = {}) => {
    const url = String(input);
    if (url.startsWith("https://generativelanguage.googleapis.com")) {
      state.gemini += 1;
      const step = script.shift();
      if (!step) throw new Error("script ran out");
      return step();
    }
    if (url.startsWith("https://www.googleapis.com")) {
      return Response.json({ items: [{ id: { videoId: "vid00000001" }, snippet: { title: "The End of the World" } }] });
    }
    const args = opts.body ? JSON.parse(String(opts.body)) : {};
    if (url.endsWith("/take_daily")) {
      const used = (state.units.get(args.p_name) ?? 0) + 1;
      state.units.set(args.p_name, used);
      return Response.json(used);
    }
    return Response.json(url.endsWith("/get_daily") ? 0 : null);
  });
  return state;
}

async function ask(message: string, headers: Record<string, string> = {}) {
  const res = await POST(
    new Request("https://jubeline.test/api/puff", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.1.0.${++ipN}`, ...headers },
      body: JSON.stringify({ message }),
    }),
  );
  return res.json();
}

/** Units taken from the shared cap and from this person's cap. */
function taken(units: Map<string, number>) {
  const person = [...units].filter(([name]) => name.startsWith("puff:")).reduce((n, [, used]) => n + used, 0);
  return { shared: units.get("puff-gemini") ?? 0, person };
}

test("503 then OK answers, and the retry costs no second unit", async (ctx) => {
  const w = world(ctx, [fails(503), ok({ text: "Hi there." })]);
  const body = await ask("hello puff");
  assert.equal(body.reply, "Hi there.");
  assert.equal(body.mode, "ai");
  assert.equal(w.gemini, 2);
  assert.deepEqual(taken(w.units), { shared: 1, person: 1 });
  assert.equal(w.logs.length, 1);
  assert.match(w.logs[0], /^\[puff\] gemini failed kind=503 model=[\w.-]+ round=1 ms=\d+$/);
});

test("503 twice stops there, says it is a short problem, and logs nothing personal", async (ctx) => {
  const w = world(ctx, [fails(503), fails(503)]);
  const body = await ask("what is my secret song");
  assert.equal(w.gemini, 2);
  assert.equal(body.rest, "error");
  assert.match(body.reply, /^Puff had a short problem\. Please try again\. Try: /);
  assert.deepEqual(taken(w.units), { shared: 1, person: 1 });
  assert.equal(w.logs.length, 2);
  for (const line of w.logs) assert.doesNotMatch(line, /secret|10\.1\.|test-shared-key/);
});

test("a timeout and a network error are each retried once", async (ctx) => {
  const w = world(ctx, [throws("TimeoutError"), ok({ text: "Back." }), throws("TypeError"), ok({ text: "Back." })]);
  assert.equal((await ask("hello puff")).reply, "Back.");
  assert.equal((await ask("hello puff")).reply, "Back.");
  assert.equal(w.gemini, 4);
  assert.match(w.logs[0], /kind=timeout /);
  assert.match(w.logs[1], /kind=network /);
});

test("429 and other 4xx are not retried", async (ctx) => {
  const w = world(ctx, [fails(400), fails(429)]);
  assert.equal((await ask("hello puff")).rest, "error");
  assert.equal((await ask("hello puff")).rest, "limit");
  assert.equal(w.gemini, 2);
  assert.ok(geminiRest.until > Date.now());
});

test("the per-minute limit can refuse the retry, and the first error is what gets reported", async (ctx) => {
  const w = world(ctx, [fails(503)]);
  let takes = 0;
  ctx.mock.method(geminiRpm, "take", () => ++takes === 1);
  assert.equal((await ask("hello puff")).rest, "error");
  assert.equal(w.gemini, 1);
  assert.equal(takes, 2);
});

test("no retry once the time budget is nearly spent", async (ctx) => {
  let now = Date.now();
  ctx.mock.method(Date, "now", () => now);
  const w = world(ctx, [
    () => {
      now += 29_000;
      throw new DOMException("slow", "TimeoutError");
    },
  ]);
  assert.equal((await ask("hello puff")).rest, "error");
  assert.equal(w.gemini, 1);
});

test("a failure in a later round keeps the song already set to play", async (ctx) => {
  const w = world(ctx, [
    ok(call("search_song", { query: "later round song" })),
    ok(call("play", { video_id: "vid00000001" })),
    fails(503),
    fails(503),
  ]);
  const body = await ask("find me that song about endings");
  assert.equal(body.reply, "Playing The End of the World.");
  assert.equal(body.actions[0].type, "play");
  assert.equal(body.mode, "ai");
  assert.equal(body.rest, undefined);
  assert.match(w.logs[1], /kind=503 .*round=3 /);
});

test("a 429 in a later round still rests the shared key", async (ctx) => {
  world(ctx, [ok(call("control", { command: "next" })), fails(429)]);
  const body = await ask("something else now");
  assert.deepEqual(body.actions, [{ type: "control", command: "next" }]);
  assert.ok(geminiRest.until > Date.now());
});

test("the person's own key is retried without touching any limit", async (ctx) => {
  const w = world(ctx, [fails(500), ok({ text: "Hi." })]);
  ctx.mock.method(geminiRpm, "take", () => false);
  const body = await ask("hello puff", { "x-gemini-key": "AIza" + "x".repeat(35) });
  assert.equal(body.reply, "Hi.");
  assert.deepEqual(taken(w.units), { shared: 0, person: 0 });
});

test("with the AI down, the user's sentence still plays the song", async (ctx) => {
  world(ctx, [fails(503), fails(503)]);
  const body = await ask(SENTENCE);
  assert.equal(body.reply, "Playing The End of the World.");
  assert.equal(body.actions[0].track.id, "vid00000001");
  assert.equal(body.mode, "basic");
  assert.equal(body.rest, "error");
});
