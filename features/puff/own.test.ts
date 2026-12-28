import { test } from "node:test";
import assert from "node:assert/strict";
import { askOwn, hearOwn, readSearch, testOwn, type OwnDeps } from "./own.ts";
import { PuffError } from "./own-call.ts";
import { PRESETS, serviceOf, voiceOff } from "./services.ts";
import type { PuffContext, PuffResponse } from "./types.ts";

const KEYS = { gemini: "gemini-secret", youtube: "youtube-secret", ai: "ai-secret", anthropic: "anthropic-secret" };
const CTX: PuffContext = { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" };
const id = (n: number) => `song${String(n).padStart(7, "0")}`;
const SONGS = Array.from({ length: 10 }, (_, n) => ({ id: id(n), title: `Song ${n}`, channel: "Band", thumb: "" }));

const base = { tone: "friendly" as const, lang: "", amodel: "claude-haiku-5-5", url: "", model: "test-model" };
const claude = { ...base, prov: "anthropic" as const };
const compat = (url: string, model = "test-model") => ({ ...base, prov: "compat" as const, url, model });
const openai = compat("https://api.openai.com/v1");
const groq = compat("https://api.groq.com/openai/v1");
const router = compat("https://openrouter.ai/api/v1");
const ollama = compat("http://localhost:11434/v1", "llama3.2");

type Step = { status?: number; json?: unknown; text?: string } | Error;
type Sent = { url: string; init: RequestInit; body: any };

function setup(steps: Step[], over: Partial<OwnDeps> = {}) {
  const sent: Sent[] = [];
  const searches: string[] = [];
  const recordings: Blob[] = [];
  let clock = 0;
  const deps: OwnDeps = {
    fetch: async (url, init) => {
      const body = init.body instanceof FormData ? init.body : JSON.parse(String(init.body));
      sent.push({ url, init, body });
      const step = steps.shift();
      if (!step) throw new Error("the test has no more replies");
      if (step instanceof Error) throw step;
      return new Response(step.text ?? JSON.stringify(step.json), { status: step.status ?? 200 });
    },
    readKey: async (kind) => KEYS[kind],
    search: async (query) => {
      searches.push(query);
      return { ok: true, results: SONGS };
    },
    gemini: async (recording) => {
      recordings.push(recording);
      return { reply: "", heard: "play some jazz", actions: [], mode: "ai", aiRemaining: 5 };
    },
    now: () => clock,
    wait: async (ms) => void (clock += ms),
    ...over,
  };
  return { deps, sent, searches, recordings, pass: (ms: number) => (clock += ms) };
}

type Call = [name: string, args: unknown];
/** The same model turn, in the shape each kind of service sends. */
const says = {
  messages: (text: string, calls: Call[] = [], stop = calls.length ? "tool_use" : "end_turn") => ({
    json: {
      stop_reason: stop,
      content: [
        { type: "thinking", thinking: "", signature: "signed" },
        ...(text ? [{ type: "text", text }] : []),
        ...calls.map(([name, input], n) => ({ type: "tool_use", id: `call${n}`, name, input })),
      ],
    },
  }),
  responses: (text: string, calls: Call[] = [], more: object = {}) => ({
    json: {
      status: "completed",
      error: null,
      output: [
        { type: "reasoning", id: "r1", encrypted_content: "sealed" },
        ...(text ? [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }] : []),
        ...calls.map(([name, args], n) => ({ type: "function_call", call_id: `call${n}`, name, arguments: JSON.stringify(args) })),
      ],
      ...more,
    },
  }),
  chat: (text: string, calls: Call[] = [], finish = calls.length ? "tool_calls" : "stop") => ({
    json: {
      choices: [
        {
          finish_reason: finish,
          message: {
            role: "assistant",
            content: text || null,
            ...(calls.length && {
              tool_calls: calls.map(([name, args], n) => ({
                id: `call${n}`,
                type: "function",
                function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
              })),
            }),
          },
        },
      ],
    },
  }),
};

const SERVICES = [
  { name: "Anthropic", cfg: claude, turn: says.messages, url: "https://api.anthropic.com/v1/messages" },
  { name: "OpenAI", cfg: openai, turn: says.responses, url: "https://api.openai.com/v1/responses" },
  { name: "Groq", cfg: groq, turn: says.chat, url: "https://api.groq.com/openai/v1/chat/completions" },
  { name: "OpenRouter", cfg: router, turn: says.chat, url: "https://openrouter.ai/api/v1/chat/completions" },
  { name: "Ollama", cfg: ollama, turn: says.chat, url: "http://localhost:11434/v1/chat/completions" },
];
const MAKE = "Make me a 90s rock playlist";
const search: Call = ["search_song", { query: "90s rock", for_playlist: true }];
const failsWith = (text: string | RegExp) => (e: unknown) => {
  assert.ok(e instanceof PuffError, String(e));
  if (typeof text === "string") assert.equal(e.message, text);
  else assert.match(e.message, text);
  return true;
};

for (const { name, cfg, turn, url } of SERVICES) {
  test(`${name}: a playlist is built from searched songs and invented ids are dropped`, async () => {
    const t = setup([
      turn("", [search]),
      turn("", [["create_playlist", { name: "90s Rock", video_ids: [id(0), "madeupsong1", id(1)] }]]),
      turn("Here is your playlist."),
    ]);
    const out = await askOwn(cfg, MAKE, CTX, t.deps);
    assert.equal(out.reply, "Here is your playlist.");
    assert.equal(out.playlist?.name, "90s Rock");
    assert.deepEqual(out.playlist?.tracks.map((s) => s.id), [id(0), id(1)]);
    assert.deepEqual(out.actions, []);
    assert.deepEqual(t.searches, ["90s rock"]);
    assert.deepEqual(t.sent.map((s) => s.url), [url, url, url]);
  });

  test(`${name}: only its own key is sent, only to its own address, and never in the body`, async () => {
    const t = setup([turn("Hello.")]);
    await askOwn(cfg, "Tell me about jazz", CTX, t.deps);
    const [{ init }] = t.sent;
    const headers = JSON.stringify(init.headers);
    const mine = name === "Anthropic" ? "anthropic-secret" : "ai-secret";
    assert.ok(headers.includes(mine));
    for (const key of Object.values(KEYS)) {
      if (key !== mine) assert.ok(!headers.replace(mine, "").includes(key));
      assert.ok(!String(init.body).includes(key));
    }
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
  });

  test(`${name}: "heard" is not offered and tool_choice is never forced`, async () => {
    const t = setup([turn("Hello.")]);
    await askOwn(cfg, "Tell me about jazz", CTX, t.deps);
    const names = t.sent[0].body.tools.map((x: any) => x.name ?? x.function.name);
    assert.deepEqual(names, ["search_song", "my_music", "play", "queue", "create_playlist", "control", "volume"]);
    assert.ok(!("tool_choice" in t.sent[0].body));
  });

  test(`${name}: a failure after a song was chosen keeps the song and does nothing twice`, async () => {
    const t = setup([
      turn("", [["search_song", { query: "jazz" }]]),
      turn("", [["play", { video_id: id(2) }]]),
      { status: 503, json: {} },
      { status: 503, json: {} },
    ]);
    const out = await askOwn(cfg, "I want some jazz", CTX, t.deps);
    assert.deepEqual(out.actions, [{ type: "play", track: SONGS[2] }]);
    assert.equal(out.reply, "Playing Song 2.");
    assert.equal(t.searches.length, 1);
    assert.equal(t.sent.length, 4);
  });

  test(`${name}: a retry in the middle does not repeat the search or the action`, async () => {
    const t = setup([
      turn("", [["search_song", { query: "jazz" }]]),
      { status: 500, json: {} },
      turn("", [["play", { video_id: id(2) }]]),
      new TypeError("Failed to fetch"),
      turn("Enjoy."),
    ]);
    const out = await askOwn(cfg, "I want some jazz", CTX, t.deps);
    assert.equal(out.actions.length, 1);
    assert.equal(out.reply, "Enjoy.");
    assert.equal(t.searches.length, 1);
  });
}

test("Anthropic gets its own blocks back unchanged and all results in one message", async () => {
  const first = says.messages("Looking.", [["search_song", { query: "a" }], ["search_song", { query: "b" }]]);
  const t = setup([first, says.messages("Done.")]);
  await askOwn(claude, "Find me two songs", CTX, t.deps);
  const { messages, max_tokens, thinking } = t.sent[1].body;
  assert.equal(messages.length, 3);
  assert.deepEqual(messages[1], { role: "assistant", content: first.json.content });
  assert.deepEqual(messages[2].content.map((b: any) => [b.type, b.tool_use_id]), [["tool_result", "call0"], ["tool_result", "call1"]]);
  assert.equal(thinking, undefined);
  assert.ok(max_tokens >= 4096, "thinking counts toward the limit, so a small one gives empty replies");
});

test("OpenAI gets its whole output back, is told not to store it, and tools are not strict", async () => {
  const first = says.responses("", [["search_song", { query: "a" }]]);
  const t = setup([first, says.responses("Done.")]);
  await askOwn(openai, "Find me a song", CTX, t.deps);
  const { input, store, tools } = t.sent[1].body;
  assert.deepEqual(input.slice(1, 3), first.json.output);
  assert.equal(input[3].type, "function_call_output");
  assert.equal(input[3].call_id, "call0");
  assert.equal(store, false);
  assert.ok(tools.every((x: any) => x.strict === false));
});

test("chat services get the tool calls back with one result for each", async () => {
  const t = setup([says.chat("", [["search_song", { query: "a" }], ["control", "{broken"]]), says.chat("Done.")]);
  const out = await askOwn(groq, "Find me a song", CTX, t.deps);
  const { messages } = t.sent[1].body;
  assert.deepEqual(messages.slice(2).map((m: any) => [m.role, m.tool_call_id]), [
    ["assistant", undefined],
    ["tool", "call0"],
    ["tool", "call1"],
  ]);
  assert.match(messages[4].content, /not valid JSON/);
  assert.deepEqual(out.actions, []);
});

test("one request makes at most two real searches and stops after five turns", async () => {
  const again = () => says.chat("", [["search_song", { query: "more" }]]);
  const t = setup(Array.from({ length: 9 }, again));
  const out = await askOwn(groq, "Find me songs", CTX, t.deps);
  assert.equal(t.searches.length, 2);
  assert.equal(t.sent.length, 5);
  assert.deepEqual(out.actions, []);
});

test("used-up searches reach the model as a reason, and the reply says so without one", async () => {
  const t = setup([says.chat("", [search]), says.chat("")], { search: async () => ({ ok: false, reason: "user_cap" }) });
  const out = await askOwn(groq, MAKE, CTX, t.deps);
  assert.match(t.sent[1].body.messages[3].content, /used up for today/);
  assert.match(out.reply, /You used your YouTube searches for today/);
});

test("search answers are mapped, and broken songs are dropped", async () => {
  const from = (json: unknown, status = 200) => readSearch(async () => new Response(JSON.stringify(json), { status }));
  assert.deepEqual(await from({ results: [SONGS[0], { id: "bad", title: "x" }], cached: true }), { ok: true, results: [SONGS[0]], cached: true });
  for (const reason of ["cap", "user_cap", "no_key"])
    assert.deepEqual(await from({ error: reason, message: "Why." }, 429), { ok: false, reason, message: "Why." });
  assert.equal((await from({ message: "Check your key." }, 400)).ok, false);
  assert.deepEqual(await readSearch(async () => Promise.reject(new TypeError("offline"))), { ok: false, reason: "upstream" });
});

test("simple commands never reach the AI", async () => {
  const t = setup([]);
  assert.deepEqual((await askOwn(claude, "pause", CTX, t.deps)).actions, [{ type: "control", command: "pause" }]);
  assert.equal((await askOwn(claude, "play bohemian rhapsody", CTX, t.deps)).actions[0].type, "play");
  assert.equal(t.sent.length, 0);
});

test("asking to play a playlist goes to the AI, not to a plain search", async () => {
  const t = setup([says.messages("Sure.")]);
  await askOwn(claude, "play me a 90s rock playlist", CTX, t.deps);
  assert.equal(t.sent.length, 1);
  assert.equal(t.searches.length, 0);
});

const NO_TOOLS: [string, typeof ollama, Step][] = [
  ["Ollama", ollama, { status: 400, json: { error: { message: "registry.ollama.ai/library/llama3.2 does not support tools" } } }],
  ["OpenRouter", router, { status: 404, json: { error: { code: 404, message: "No endpoints found that support tool use." } } }],
  ["Groq", groq, { status: 400, json: { error: { message: "`tool calling` is not supported with this model" } } }],
];
for (const [name, cfg, refusal] of NO_TOOLS) {
  test(`${name}: a model without tools still does one command, and says it can't make playlists`, async () => {
    const one = setup([refusal, says.chat("play miles davis")]);
    const out = await askOwn(cfg, "I want some jazz", CTX, one.deps);
    assert.deepEqual(one.searches, ["miles davis"]);
    assert.equal(out.actions[0].type, "play");
    assert.ok(!("tools" in one.sent[1].body));

    const list = setup([refusal]);
    const said = await askOwn(cfg, MAKE, CTX, list.deps);
    assert.match(said.reply, /can’t make playlists/);
    assert.equal(list.sent.length, 1);
  });
}

test("a cut-off turn runs nothing, and a refusal is said plainly", async () => {
  const play: Call = ["control", { command: "clear_queue" }];
  const cut = [
    [claude, says.messages("", [play], "max_tokens")],
    [openai, says.responses("", [play], { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } })],
    [groq, says.chat("", [play], "length")],
  ] as const;
  for (const [cfg, step] of cut) {
    const out = await askOwn(cfg, "Do something", CTX, setup([step]).deps);
    assert.deepEqual(out.actions, []);
    assert.match(out.reply, /cut off/);
  }
  const refused = [
    [claude, says.messages("", [], "refusal"), /^Anthropic declined/],
    [openai, { json: { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "no" }] }] } }, /^OpenAI declined/],
    [groq, says.chat("", [], "content_filter"), /^Groq declined/],
  ] as const;
  for (const [cfg, step, text] of refused) assert.match((await askOwn(cfg, "Do something", CTX, setup([step]).deps)).reply, text);
});

const timeout = Object.assign(new Error("slow"), { name: "TimeoutError" });
const err = (status: number, error: unknown = {}): Step => ({ status, json: { error } });

test("a short problem is tried once more, and only once", async () => {
  for (const bad of [err(408), err(500), err(502), err(503), err(504), err(529), timeout, new TypeError("Failed to fetch")]) {
    const ok = setup([bad, says.messages("Hi.")]);
    assert.equal((await askOwn(claude, "Hello there", CTX, ok.deps)).reply, "Hi.");
    const down = setup([bad, bad, says.messages("Hi.")]);
    await assert.rejects(askOwn(claude, "Hello there", CTX, down.deps), PuffError);
    assert.equal(down.sent.length, 2);
  }
});

const REASONS: [string, typeof claude | typeof openai, Step, string | RegExp][] = [
  ["wrong key", claude, err(401), "Anthropic didn’t accept your API key. Check it in Settings."],
  ["blocked organization", claude, err(401, { message: "CORS requests are not allowed for this Organization" }), /organization blocks requests/],
  ["not allowed", openai, err(403), /^OpenAI didn’t allow this request/],
  ["limit", groq, err(429, { code: "rate_limit_exceeded" }), "You reached a Groq limit. Wait a minute, then try again."],
  ["no credit", openai, err(429, { type: "insufficient_quota" }), /^Your OpenAI credit or spending limit is used up/],
  ["no credit", router, err(402), /^Your OpenRouter credit/],
  ["no credit", claude, err(400, { message: "Your credit balance is too low" }), /^Your Anthropic credit/],
  ["unknown model", openai, err(404, { code: "model_not_found" }), "OpenAI can’t find the model “test-model”. Check the model name in Settings."],
  ["bad request", claude, err(400, { message: "nope" }), /^Anthropic couldn’t use this request/],
];
for (const [what, cfg, step, text] of REASONS) {
  test(`${serviceOf(cfg).name}, ${what}: says why, and is not tried again`, async () => {
    const t = setup([step]);
    await assert.rejects(askOwn(cfg, "Hello there", CTX, t.deps), failsWith(text));
    assert.equal(t.sent.length, 1);
  });
}

test("no connection, a slow service and a short problem each have their own message", async () => {
  const say = (cfg: typeof claude | typeof openai, step: Step) => askOwn(cfg, "Hello there", CTX, setup([step, step]).deps);
  await assert.rejects(say(openai, new TypeError("Failed to fetch")), failsWith("I can’t connect to OpenAI. Check your connection."));
  await assert.rejects(say(ollama, new TypeError("Failed to fetch")), failsWith(/^I can’t connect to Ollama\. Check that it’s running/));
  await assert.rejects(say(claude, timeout), failsWith("Anthropic took too long to answer. Please try again."));
  await assert.rejects(say(claude, err(529)), failsWith("Anthropic had a short problem. Please try again."));
  await assert.rejects(say(router, { json: { error: { code: 502, message: "down" } } }), failsWith(/^OpenRouter had a short problem/));
});

test("a raw reply or a key never shows up in an error", async () => {
  const raw = "raw-provider-text ai-secret";
  for (const step of [err(400, { message: raw }), err(401, { message: raw }), { status: 500, text: raw }, { text: raw }] as Step[])
    await assert.rejects(askOwn(openai, "Hello there", CTX, setup([step, step]).deps), (e: Error) => {
      assert.doesNotMatch(e.message + String(e.cause ?? ""), /raw-provider|secret/);
      return e instanceof PuffError;
    });
});

test("a missing key or an unsafe address stops before anything is sent", async () => {
  const none = setup([], { readKey: async () => "" });
  await assert.rejects(askOwn(openai, "Hello there", CTX, none.deps), failsWith("Add your OpenAI API key in Settings."));
  await assert.rejects(askOwn(claude, "Hello there", CTX, none.deps), failsWith("Add your Anthropic API key in Settings."));
  const plain = setup([]);
  await assert.rejects(askOwn(compat("http://example.com/v1"), "Hello there", CTX, plain.deps), failsWith(/^Use HTTPS/));
  assert.equal(none.sent.length + plain.sent.length, 0);
});

test("Ollama works without a key", async () => {
  const t = setup([says.chat("Hi.")], { readKey: async () => "" });
  await askOwn(ollama, "Hello there", CTX, t.deps);
  assert.ok(!JSON.stringify(t.sent[0].init.headers).toLowerCase().includes("authorization"));
});

test("all turns together stay inside one time limit", async () => {
  const t = setup([]);
  let turns = 0;
  t.deps.fetch = async () => {
    turns += 1;
    t.pass(25_000);
    return new Response(JSON.stringify(says.chat("", [["search_song", { query: "a" }]]).json));
  };
  await assert.rejects(askOwn(groq, "Find me songs", CTX, t.deps), failsWith(/^Groq took too long/));
  assert.equal(turns, 3);
});

test("the connection test says whether the model can make playlists", async () => {
  assert.match(await testOwn(claude, setup([says.messages("OK")]).deps), /Playlists should work/);
  assert.match(await testOwn(ollama, setup([NO_TOOLS[0][2], says.chat("OK")]).deps), /can’t make playlists/);
  await assert.rejects(testOwn(openai, setup([err(401)]).deps), failsWith(/didn’t accept your API key/));
});

const clip = (type = "audio/webm;codecs=opus", size = 5000) => ({ blob: new Blob([new Uint8Array(size)], { type }), ms: 4000 });

test("OpenAI and Groq get the recording straight from the device, with their own model and language field", async () => {
  const cases = [
    [openai, "https://api.openai.com/v1/audio/transcriptions", "gpt-transcribe", "languages[]"],
    [groq, "https://api.groq.com/openai/v1/audio/transcriptions", "whisper-large-v3-turbo", "language"],
  ] as const;
  for (const [cfg, url, model, field] of cases) {
    const t = setup([{ json: { text: " play some jazz\n" } }]);
    assert.equal(await hearOwn({ ...cfg, lang: "pt" }, clip(), t.deps), "play some jazz");
    const [{ body, init, url: to }] = t.sent;
    assert.equal(to, url);
    assert.equal(body.get("model"), model);
    assert.equal(body.get(field), "pt");
    assert.equal(body.get("file").name, "voice.webm");
    assert.equal(body.get("file").type, "audio/webm");
    assert.equal((init.headers as any).authorization, "Bearer ai-secret");
    assert.ok(!("content-type" in (init.headers as any)), "the browser must write the form boundary itself");
    assert.equal(t.recordings.length, 0);
  }
});

test("no language is sent when it is automatic or has no two-letter code", async () => {
  for (const lang of ["", "auto", "fil"]) {
    const t = setup([{ json: { text: "hi" } }]);
    await hearOwn({ ...groq, lang }, clip(), t.deps);
    assert.equal(t.sent[0].body.get("language"), null);
  }
});

test("a recording that is too big, too long or the wrong kind is not sent", async () => {
  const t = setup([]);
  await assert.rejects(hearOwn(openai, clip("audio/webm", 2_000_001), t.deps), failsWith(/too long/));
  await assert.rejects(hearOwn(openai, { ...clip(), ms: 70_000 }, t.deps), failsWith(/too long/));
  await assert.rejects(hearOwn(openai, clip("text/html"), t.deps), failsWith(/can’t read this kind/));
  assert.equal(t.sent.length, 0);
});

test("a failed transcription is tried once more, and its errors name the service", async () => {
  const again = setup([err(503), { json: { text: "hi" } }]);
  assert.equal(await hearOwn(groq, clip(), again.deps), "hi");
  await assert.rejects(hearOwn(groq, clip(), setup([err(401)]).deps), failsWith(/^Groq didn’t accept your API key/));
  await assert.rejects(hearOwn(openai, clip(), setup([err(404, { code: "model_not_found" })]).deps), failsWith(/can use gpt-transcribe/));
});

test("with Claude, the recording goes to Gemini and nothing goes to Anthropic", async () => {
  const t = setup([]);
  assert.equal(await hearOwn(claude, clip(), t.deps), "play some jazz");
  assert.equal(t.recordings.length, 1);
  assert.equal(t.sent.length, 0);
});

test("with Claude, a resting Gemini is explained", async () => {
  const resting = (rest: PuffResponse["rest"]) => async () =>
    ({ reply: "Puff is resting.", actions: [], mode: "basic", rest, aiRemaining: 0 }) satisfies PuffResponse;
  const hear = (rest: PuffResponse["rest"]) => hearOwn(claude, clip(), setup([], { gemini: resting(rest) }).deps);
  await assert.rejects(hear("user_cap"), failsWith("Voice input uses Google Gemini, which has reached your limit for today. You can still type to Puff."));
  await assert.rejects(hear("no_key"), failsWith(/isn’t set up here/));
});

test("the microphone is off for every other service, with the reason", async () => {
  for (const cfg of [router, ollama, compat("https://ai.example.com/v1"), compat("https://api.openai.com.evil.example/v1")]) {
    const t = setup([]);
    await assert.rejects(hearOwn(cfg, clip(), t.deps), failsWith(voiceOff(cfg)));
    assert.match(voiceOff(cfg), /^Voice input doesn’t work with /);
    assert.equal(t.sent.length + t.recordings.length, 0);
  }
  for (const cfg of [claude, openai, groq, compat("https://API.openai.com/v1/")]) assert.equal(voiceOff(cfg), "");
});

test("each preset is recognized by its address", () => {
  for (const { name, url } of PRESETS) assert.equal(serviceOf(compat(url)).name, name);
});
