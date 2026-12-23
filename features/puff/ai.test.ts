import { test } from "node:test";
import assert from "node:assert/strict";
import { AUDIO_MAX_B64, CUT_OFF, readAudio, REPLY_TOKENS, runGemini, transcribe, type Deps, type GeminiResult } from "./ai.ts";

const ctx = { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" as const };
const tracks = [1, 2, 3].map((n) => ({ id: `vid${n}`, title: `Song ${n}`, channel: "Chan", thumb: "" }));

const call = (name: string, args: Record<string, unknown>) => ({ functionCall: { name, args } });
const turn = (...parts: object[]): GeminiResult => ({ candidates: [{ content: { parts: parts as never } }] });

function deps(script: GeminiResult[], searches: string[] = []): Deps & { bodies: Record<string, unknown>[] } {
  const bodies: Record<string, unknown>[] = [];
  return {
    bodies,
    call: async (body) => {
      bodies.push(JSON.parse(JSON.stringify(body)));
      const next = script.shift();
      if (!next) throw new Error("script ran out");
      return next;
    },
    search: async (q) => {
      searches.push(q);
      return { ok: true, results: tracks };
    },
  };
}

test("vague request becomes search, then play and queue", async () => {
  const searches: string[] = [];
  const d = deps(
    [
      turn(call("search_song", { query: "chill lofi" })),
      turn(call("play", { video_id: "vid1" }), call("queue", { video_id: "vid2", position: "next" })),
      turn({ text: "Here is something chill." }),
    ],
    searches,
  );
  const out = await runGemini("play something chill", ctx, d);
  assert.deepEqual(searches, ["chill lofi"]);
  assert.equal(out.reply, "Here is something chill.");
  assert.deepEqual(out.actions, [
    { type: "play", track: tracks[0] },
    { type: "queue", track: tracks[1], position: "next" },
  ]);

  const last = d.bodies[2].contents as { role: string }[];
  assert.deepEqual(last.map((c) => c.role), ["user", "model", "user", "model", "user"]);
});

test("invented ids are rejected and not played", async () => {
  const d = deps([turn(call("play", { video_id: "madeup12345" })), turn({ text: "Sorry." })]);
  const out = await runGemini("play it", ctx, d);
  assert.deepEqual(out.actions, []);
  const answer = (d.bodies[1].contents as { parts: { functionResponse?: { response: { error?: string } } }[] }[])[2];
  assert.match(answer.parts[0].functionResponse!.response.error!, /Unknown id/);
});

test("controls and volume pass through; reply falls back to a summary", async () => {
  const d = deps([turn(call("control", { command: "next" }), call("volume", { change: 15 })), turn()]);
  const out = await runGemini("skip and louder", ctx, d);
  assert.deepEqual(out.actions, [
    { type: "control", command: "next" },
    { type: "volume", delta: 15 },
  ]);
  assert.equal(out.reply, "Done.");
});

test("an unknown command is refused", async () => {
  const d = deps([turn(call("control", { command: "format_disk" })), turn({ text: "No." })]);
  const out = await runGemini("x", ctx, d);
  assert.deepEqual(out.actions, []);
});

test("search is limited to two per request and the loop always ends", async () => {
  const searches: string[] = [];
  const d = deps(
    [
      turn(call("search_song", { query: "a1" })),
      turn(call("search_song", { query: "a2" })),
      turn(call("search_song", { query: "a3" })),
      turn({ text: "ok" }),
    ],
    searches,
  );
  const out = await runGemini("x", ctx, d);
  assert.deepEqual(searches, ["a1", "a2"]);
  assert.equal(out.reply, "ok");
  const lastCfg = d.bodies[3].toolConfig as { functionCallingConfig: { mode: string } };
  assert.equal(lastCfg.functionCallingConfig.mode, "NONE");
});

test("only titles and player state are sent to Gemini", async () => {
  const d = deps([turn({ text: "hi" })]);
  await runGemini("hello", { ...ctx, title: "Song X", channel: "Band", playing: true }, d);
  const sent = JSON.stringify(d.bodies[0].contents);
  assert.match(sent, /Song X/);
  assert.match(sent, /hello/);
});

test("a voice clip goes to Gemini as inline audio and the reply still runs tools", async () => {
  const clip = { mime: "audio/webm", data: "A".repeat(400) };
  const d = deps([turn(call("control", { command: "next" })), turn({ text: 'I heard "next song". Skipping.' })]);
  const out = await runGemini("", ctx, d, clip);
  const first = (d.bodies[0].contents as { parts: Record<string, unknown>[] }[])[0].parts;
  assert.equal(first.length, 2);
  assert.deepEqual(first[1], { inlineData: { mimeType: "audio/webm", data: clip.data } });
  assert.match(String(first[0].text), /spoken in the audio clip/);
  assert.deepEqual(out.actions, [{ type: "control", command: "next" }]);
});

test("readAudio accepts a WebM clip with a codec suffix and rejects bad input", () => {
  const data = "QUJD".repeat(50);
  assert.deepEqual(readAudio({ mime: "audio/webm;codecs=opus", data }), { mime: "audio/webm", data });
  assert.equal(readAudio({ mime: "video/mp4", data }), null);
  assert.equal(readAudio({ mime: "audio/webm", data: "x" }), null);
  assert.equal(readAudio({ mime: "audio/webm", data: "A".repeat(AUDIO_MAX_B64 + 4) }), null);
  assert.equal(readAudio({ mime: "audio/webm", data: "not base64 !!" + "A".repeat(200) }), null);
  assert.equal(readAudio(null), null);
});

test("spoken request returns what Puff heard without adding an action", async () => {
  const d = deps([turn(call("heard", { text: "next song please" }), call("control", { command: "next" })), turn({ text: "Skipping." })]);
  const out = await runGemini("", ctx, d, { mime: "audio/webm", data: "A".repeat(200) });
  assert.equal(out.heard, "next song please");
  assert.equal(out.reply, "Skipping.");
  assert.deepEqual(out.actions, [{ type: "control", command: "next" }]);
});

test("transcribe returns only the spoken words", async () => {
  let sent: Record<string, unknown> = {};
  const words = await transcribe(
    {
      call: async (body) => {
        sent = body;
        return { candidates: [{ content: { parts: [{ text: "  play some jazz " }] } }] };
      },
    },
    { mime: "audio/webm", data: "A".repeat(200) },
  );
  assert.equal(words, "play some jazz");
  assert.ok(!("tools" in sent));
});

test("a reply cut off at the token limit is said plainly and its calls are not run", async () => {
  const cut: GeminiResult = { candidates: [{ content: { parts: [call("play", { video_id: "vid1" }), { text: "Here is" }] as never }, finishReason: "MAX_TOKENS" }] };
  const d = deps([cut]);
  const out = await runGemini("play something", ctx, d);
  assert.deepEqual(out.actions, []);
  assert.equal(out.reply, CUT_OFF);
  assert.equal((d.bodies[0].generationConfig as { maxOutputTokens: number }).maxOutputTokens, REPLY_TOKENS);
});

test("a cut-off final turn keeps what earlier turns did", async () => {
  const cut: GeminiResult = { candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] };
  const d = deps([turn(call("control", { command: "next" })), cut]);
  const out = await runGemini("skip", ctx, d);
  assert.deepEqual(out.actions, [{ type: "control", command: "next" }]);
  assert.equal(out.reply, "Done.");
});

test("the output limit fits a 25-song playlist call with room to think", () => {
  const ids = Array.from({ length: 25 }, (_, i) => `"abcdefghi${String(i).padStart(2, "0")}"`).join(",");
  const call = `{"name":"create_playlist","args":{"name":"${"x".repeat(60)}","video_ids":[${ids}]}}`;
  // Worst case of 1 token per 2 characters for random ids, plus a full 280-character reply at 4 per token.
  const need = Math.ceil(call.length / 2) + 70;
  assert.ok(REPLY_TOKENS - need >= 600, `only ${REPLY_TOKENS - need} left for thinking`);
});
