import { test } from "node:test";
import assert from "node:assert/strict";
import { runGemini, type Deps, type GeminiResult } from "./puffAi.ts";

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
  // the model's turn and our answer were sent back in order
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
