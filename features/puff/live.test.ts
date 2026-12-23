import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DUCK_HOLD_MS,
  LIVE_WS,
  LiveSession,
  SESSION_SEARCHES,
  duckedVolume,
  readSearch,
  readTokenReply,
  type LiveDeps,
  type LiveState,
  type Sock,
  type TokenReply,
} from "./live.ts";
import { pcmToFloat, toBase64 } from "./audio.ts";
import { liveTools, originOk, readToken, tokenRequest } from "./live-token.ts";
import type { SearchResult } from "./tools.ts";
import type { PuffAction } from "./types.ts";

const tr = (n: number) => ({ id: `vid${String(n).padStart(8, "0")}`, title: `Song ${n}`, channel: "Chan", thumb: "" });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A fake Gemini Live socket: records what the app sends and lets the test push server messages. */
class FakeSock implements Sock {
  readyState = 0;
  binaryType?: string;
  sent: Record<string, any>[] = [];
  closedWith: number | undefined;
  onopen: Sock["onopen"] = null;
  onmessage: Sock["onmessage"] = null;
  onclose: Sock["onclose"] = null;
  onerror: Sock["onerror"] = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code?: number) {
    this.closedWith = code;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  push(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1011) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function setup(
  o: { token?: TokenReply | (() => Promise<TokenReply>); mic?: "refuse" | Promise<void>; search?: SearchResult[] } = {},
) {
  const log = {
    states: [] as [LiveState, string | undefined][],
    texts: [] as [string, string][],
    actions: [] as PuffAction[],
    drafts: [] as unknown[],
    ducks: [] as boolean[],
    released: 0,
    micStopped: 0,
    speakerClosed: 0,
    cleared: 0,
    played: 0,
    searched: [] as string[],
    tokenAsked: 0,
    order: [] as string[],
  };
  let now = 1000;
  let chunk: (b64: string, rms: number) => void = () => {};
  let idle: () => void = () => {};
  let busy = false;
  const timers: { fn: () => void; ms: number; gone?: boolean }[] = [];
  const socks: FakeSock[] = [];
  const results = [...(o.search ?? [])];
  const deps: LiveDeps = {
    speaker: (onIdle) => {
      idle = onIdle;
      return {
        play: () => {
          log.played++;
          busy = true;
        },
        clear: () => {
          log.cleared++;
          busy = false;
        },
        close: () => log.speakerClosed++,
        get busy() {
          return busy;
        },
      };
    },
    mic: async (onChunk) => {
      if (o.mic === "refuse") throw new Error("NotAllowedError");
      if (o.mic) await o.mic; // the browser's permission question, still open
      chunk = onChunk;
      return { stop: () => log.micStopped++ };
    },
    token: async () => {
      log.tokenAsked++;
      const t = o.token ?? { token: "auth_tokens/abc", model: "gemini-live-1", maxSeconds: 180 };
      return typeof t === "function" ? t() : t;
    },
    release: () => log.released++,
    open: (url) => {
      const s = new FakeSock(url);
      socks.push(s);
      return s;
    },
    search: async (q) => {
      log.searched.push(q);
      return results.shift() ?? { ok: true, results: [] };
    },
    onActions: (a) => void log.actions.push(...a),
    onDraft: (d) => {
      log.drafts.push(d);
      log.order.push("card");
    },
    onText: (from, text) => {
      log.texts.push([from, text]);
      log.order.push(`${from}: ${text}`);
    },
    onState: (s, note) => void log.states.push([s, note]),
    duck: (on) => void log.ducks.push(on),
    gate: 0.02,
    now: () => now,
    later: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    cancel: (t) => {
      if (t) (t as { gone?: boolean }).gone = true;
    },
  };
  const s = new LiveSession(deps);
  return {
    s,
    log,
    socks,
    timers,
    chunk: (rms = 0) => chunk("AAAA", rms),
    idle: () => {
      busy = false;
      idle();
    },
    advance: (ms: number) => (now += ms),
  };
}

/** Starts a session and brings it to "listening". */
async function ready(t = setup()) {
  await t.s.start();
  const sock = t.socks[0];
  sock.open();
  sock.push({ setupComplete: {} });
  return { ...t, sock };
}

test("a chat goes connecting → listening, sends setup first and audio only after setupComplete", async () => {
  const t = setup();
  await t.s.start();
  const sock = t.socks[0];
  assert.ok(sock.url.startsWith(LIVE_WS + "?access_token="));
  assert.equal(sock.binaryType, "arraybuffer");
  sock.open();
  assert.deepEqual(sock.sent[0], { setup: { model: "models/gemini-live-1" } });
  t.chunk();
  assert.equal(sock.sent.length, 1); // nothing before setupComplete
  sock.push({ setupComplete: {} });
  t.chunk();
  assert.deepEqual(sock.sent[1], { realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: "AAAA" } } });
  assert.deepEqual(
    t.log.states.map((x) => x[0]),
    ["connecting", "listening"],
  );
});

test("Puff talking ducks the music; it comes back when Puff and the user are quiet", async () => {
  const t = await ready();
  t.sock.push({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: "AAAA" } }] } } });
  assert.equal(t.s.current, "talking");
  assert.deepEqual(t.log.ducks, [true]);
  t.idle();
  assert.equal(t.s.current, "listening");
  assert.deepEqual(t.log.ducks, [true, false]);
  // The user talks: quieter again, and it holds a moment after they stop.
  t.chunk(0.5);
  assert.deepEqual(t.log.ducks, [true, false, true]);
  t.advance(DUCK_HOLD_MS - 100);
  t.chunk(0);
  assert.equal(t.log.ducks.length, 3);
  t.advance(200);
  t.chunk(0);
  assert.deepEqual(t.log.ducks, [true, false, true, false]);
});

test("talking over Puff stops its audio at once and keeps what it said so far", async () => {
  const t = await ready();
  t.sock.push({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm", data: "AAAA" } }] } } });
  t.sock.push({ serverContent: { outputTranscription: { text: "Here is a long" } } });
  t.sock.push({ serverContent: { interrupted: true } });
  assert.equal(t.log.cleared, 1);
  assert.equal(t.s.current, "listening");
  assert.deepEqual(t.log.texts, [["puff", "Here is a long…"]]);
  assert.equal(t.log.ducks.at(-1), false);
});

test("transcripts go to the chat when a turn is complete", async () => {
  const t = await ready();
  t.sock.push({ serverContent: { inputTranscription: { text: "play " } } });
  t.sock.push({ serverContent: { inputTranscription: { text: "something chill" } } });
  t.sock.push({ serverContent: { outputTranscription: { text: "Playing it now." } } });
  t.sock.push({ serverContent: { turnComplete: true } });
  assert.deepEqual(t.log.texts, [
    ["you", "play something chill"],
    ["puff", "Playing it now."],
  ]);
});

test("tool calls use the typed-chat rules: searched songs only, answered by id", async () => {
  const t = await ready(setup({ search: [{ ok: true, results: [tr(1), tr(2)] }] }));
  t.sock.push({ toolCall: { functionCalls: [{ id: "c1", name: "search_song", args: { query: "lofi" } }] } });
  await tick();
  const first = t.sock.sent.at(-1)!;
  assert.equal(first.toolResponse.functionResponses[0].id, "c1");
  assert.equal(first.toolResponse.functionResponses[0].response.results.length, 2);
  t.sock.push({
    toolCall: {
      functionCalls: [
        { id: "c2", name: "play", args: { video_id: "madeup00000" } },
        { id: "c3", name: "play", args: { video_id: tr(2).id } },
        { id: "c4", name: "delete_everything", args: {} },
      ],
    },
  });
  await tick();
  const [bad, ok, unknown] = t.sock.sent.at(-1)!.toolResponse.functionResponses;
  assert.ok(bad.response.error);
  assert.equal(ok.response.ok, true);
  assert.ok(unknown.response.error);
  assert.deepEqual(t.log.actions, [{ type: "play", track: tr(2) }]);
});

test("a playlist shows as a card; nothing is saved by voice", async () => {
  const t = await ready(setup({ search: [{ ok: true, results: [tr(1), tr(2), tr(3)] }] }));
  t.sock.push({ toolCall: { functionCalls: [{ id: "a", name: "search_song", args: { query: "rock", for_playlist: true } }] } });
  await tick();
  t.sock.push({
    toolCall: { functionCalls: [{ id: "b", name: "create_playlist", args: { name: "Rock", video_ids: [tr(1).id, tr(3).id] } }] },
  });
  await tick();
  assert.equal(t.log.drafts.length, 1);
  assert.deepEqual(t.log.drafts[0], { name: "Rock", tracks: [tr(1), tr(3)] });
  assert.match(String(t.sock.sent.at(-1)!.toolResponse.functionResponses[0].response.note), /Not saved/);
});

test("the request shows before the playlist card it asked for", async () => {
  const r = await ready(setup({ search: [{ ok: true, results: [tr(1), tr(2)] }] }));
  r.sock.push({ serverContent: { inputTranscription: { text: "a rainy playlist" } } });
  r.sock.push({ toolCall: { functionCalls: [{ id: "a", name: "search_song", args: { query: "rain", for_playlist: true } }] } });
  await tick();
  r.sock.push({ toolCall: { functionCalls: [{ id: "b", name: "create_playlist", args: { name: "Rain", video_ids: [tr(1).id] } }] } });
  await tick();
  r.sock.push({ serverContent: { outputTranscription: { text: "Here it is." }, turnComplete: true } });
  assert.deepEqual(r.log.order, ["you: a rainy playlist", "card", "puff: Here it is."]);
});

test("a cut-off sentence gets an ellipsis, a finished one does not", async () => {
  const t = await ready();
  t.sock.push({ serverContent: { outputTranscription: { text: "Done." }, interrupted: true } });
  t.sock.push({ serverContent: { outputTranscription: { text: "Here is" }, interrupted: true } });
  assert.deepEqual(t.log.texts, [
    ["puff", "Done."],
    ["puff", "Here is…"],
  ]);
});

test("each turn gets fresh limits, but the chat has a search cap", async () => {
  const pages = Array.from({ length: SESSION_SEARCHES + 2 }, (_, i) => ({ ok: true as const, results: [tr(i + 1)] }));
  const t = await ready(setup({ search: pages }));
  for (let i = 0; i < SESSION_SEARCHES + 1; i++) {
    t.sock.push({ toolCall: { functionCalls: [{ id: `s${i}`, name: "search_song", args: { query: `q${i}` } }] } });
    await tick();
    t.sock.push({ serverContent: { turnComplete: true } }); // a new request each time
  }
  assert.equal(t.log.searched.length, SESSION_SEARCHES);
  assert.match(t.sock.sent.at(-1)!.toolResponse.functionResponses[0].response.error, /No more searches in this voice chat/);
});

test("a cancelled tool call gets no answer", async () => {
  const t = await ready(setup({ search: [{ ok: true, results: [tr(1)] }] }));
  t.sock.push({ toolCallCancellation: { ids: ["x1"] } });
  const before = t.sock.sent.length;
  t.sock.push({ toolCall: { functionCalls: [{ id: "x1", name: "search_song", args: { query: "a" } }] } });
  await tick();
  assert.equal(t.sock.sent.length, before);
});

test("a dropped connection mid-chat releases everything and says so", async () => {
  const t = await ready();
  t.sock.push({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm", data: "AAAA" } }] } } });
  t.sock.push({ serverContent: { inputTranscription: { text: "louder" } } });
  t.sock.drop();
  assert.equal(t.s.current, "ended");
  assert.equal(t.log.micStopped, 1);
  assert.equal(t.log.speakerClosed, 1);
  assert.equal(t.log.released, 1);
  assert.deepEqual(t.log.ducks, [true, false]); // the music is back at its volume after the error
  assert.deepEqual(t.log.texts, [["you", "louder"]]);
  assert.match(t.log.states.at(-1)![1]!, /connection closed/);
  t.chunk(1); // a late chunk sends nothing and ducks nothing
  assert.equal(t.log.ducks.length, 2);
});

test("a connection that never gets ready says it couldn't connect", async () => {
  const t = setup();
  await t.s.start();
  t.socks[0].drop(1008);
  assert.match(t.log.states.at(-1)![1]!, /couldn't connect/);
  assert.equal(t.log.released, 1);
});

test("the time limit ends the chat", async () => {
  const t = await ready();
  const limit = t.timers.find((x) => x.ms === 180_000)!;
  limit.fn();
  assert.equal(t.s.current, "ended");
  assert.match(t.log.states.at(-1)![1]!, /time is up/);
  assert.equal(t.sock.closedWith, 1000);
  assert.equal(t.log.micStopped, 1);
});

test("Stop is safe twice and cancels the time limit", async () => {
  const t = await ready();
  t.s.stop();
  t.s.stop();
  assert.equal(t.log.released, 1);
  assert.equal(t.log.states.filter((x) => x[0] === "ended").length, 1);
  assert.equal((t.timers[0] as { gone?: boolean }).gone, true);
});

test("a refused microphone asks for no token and spends no session", async () => {
  const t = setup({ mic: "refuse" });
  await t.s.start();
  assert.equal(t.log.tokenAsked, 0);
  assert.equal(t.log.released, 0);
  assert.equal(t.log.speakerClosed, 1);
  assert.match(t.log.states.at(-1)![1]!, /microphone access/);
});

test("a refused token shows the server's message and releases the microphone", async () => {
  const t = setup({ token: { error: "user_cap", message: "You used your voice chats for today." } });
  await t.s.start();
  assert.equal(t.socks.length, 0);
  assert.equal(t.log.micStopped, 1);
  assert.equal(t.log.released, 0); // no lock was taken
  assert.equal(t.log.states.at(-1)![1], "You used your voice chats for today.");
});

test("Stop while the token is on its way opens no socket and frees the lock", async () => {
  let give: (t: TokenReply) => void = () => {};
  const t = setup({ token: () => new Promise((r) => (give = r)) });
  const started = t.s.start();
  await tick();
  t.s.stop();
  give({ token: "auth_tokens/abc", model: "gemini-live-1", maxSeconds: 180 });
  await started;
  assert.equal(t.socks.length, 0);
  assert.equal(t.log.released, 1);
  assert.equal(t.log.micStopped, 1);
});

test("Stop while the browser asks for the mic closes the mic once it is granted", async () => {
  let allow: () => void = () => {};
  const t = setup({ mic: new Promise<void>((r) => (allow = r)) });
  const started = t.s.start();
  await tick();
  t.s.stop();
  assert.equal(t.log.micStopped, 0);
  allow();
  await started;
  assert.equal(t.log.micStopped, 1);
  assert.equal(t.log.tokenAsked, 0);
  assert.equal(t.log.released, 0);
  assert.equal(t.socks.length, 0);
});

test("ducking never changes the chosen volume: it only lowers what plays", () => {
  assert.equal(duckedVolume(80, true), 24);
  assert.equal(duckedVolume(80, false), 80);
  assert.equal(duckedVolume(0, true), 0);
  assert.equal(duckedVolume(37, false), 37);
});

test("search replies from the network are checked again", () => {
  const r = readSearch(true, { results: [tr(1), { id: "bad", title: "x" }, { ...tr(2), thumb: "https://evil.test/a.jpg" }], cached: true });
  assert.ok(r.ok);
  assert.deepEqual(r.ok && r.results.map((x) => [x.id, x.thumb]), [
    [tr(1).id, ""],
    [tr(2).id, ""], // a picture from another site is dropped, not loaded
  ]);
  assert.deepEqual(readSearch(false, { error: "user_cap" }), { ok: false, reason: "user_cap" });
  assert.deepEqual(readSearch(true, "nonsense"), { ok: true, results: [], cached: false });
});

test("token replies are checked before use", () => {
  assert.deepEqual(readTokenReply(true, { token: "t", model: "gemini-live-1", maxSeconds: 99999 }), {
    token: "t",
    model: "gemini-live-1",
    maxSeconds: 900,
  });
  assert.equal("error" in readTokenReply(true, { token: "t", model: "bad model!" }), true);
  assert.deepEqual(readTokenReply(false, { error: "busy", message: "Already open." }), { error: "busy", message: "Already open." });
  assert.equal((readTokenReply(false, null) as { message: string }).message, "Voice chat couldn't start. Try again later.");
});

test("the token request locks a single use, the time limit and the setup", () => {
  const body = tokenRequest({ model: "gemini-live-1", system: "S", maxSeconds: 180, now: Date.UTC(2026, 0, 1) });
  assert.equal(body.uses, 1);
  assert.equal(body.expireTime, "2026-01-01T00:03:15.000Z");
  assert.equal(body.newSessionExpireTime, "2026-01-01T00:01:00.000Z");
  assert.equal("fieldMask" in body, false);
  assert.equal(body.bidiGenerateContentSetup.systemInstruction.parts[0].text, "S");
  assert.ok(liveTools()[0].functionDeclarations.every((d) => d.behavior === "BLOCKING" && d.name !== "heard"));
});

test("token names and origins are checked", () => {
  assert.equal(readToken({ name: "auth_tokens/abc123def456" }), "auth_tokens/abc123def456");
  assert.equal(readToken({ name: "short" }), null);
  assert.equal(readToken({ name: "auth_tokens/a b<script>" }), null);
  assert.equal(readToken(null), null);
  assert.equal(originOk(null, "https://a.test/x"), true);
  assert.equal(originOk("https://a.test", "https://a.test/x"), true);
  assert.equal(originOk("capacitor://localhost", "https://a.test/x"), true);
  assert.equal(originOk("https://a.test.evil.test", "https://a.test/x"), false);
});

test("PCM survives the trip to base64 and back", () => {
  const pcm = new Int16Array([0, 16384, -16384, 32767, -32768]);
  const back = pcmToFloat(toBase64(new Uint8Array(pcm.buffer)));
  assert.deepEqual(Array.from(back, (v) => Math.round(v * 0x8000)), [0, 16384, -16384, 32767, -32768]);
  assert.equal(pcmToFloat("not base64!!").length, 0);
});
