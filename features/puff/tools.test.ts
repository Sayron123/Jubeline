import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SEARCHES, PLAYLIST_MAX, readDraft, summarize, toolbox, type SearchResult } from "./tools.ts";
import { runGemini, type GeminiResult } from "./ai.ts";

const tr = (n: number) => ({ id: `vid${String(n).padStart(8, "0")}`, title: `Song ${n}`, channel: "Chan", thumb: "" });
const page = (from: number, n = 10) => Array.from({ length: n }, (_, i) => tr(from + i));

function searcher(results: SearchResult[]) {
  const asked: string[] = [];
  return {
    asked,
    search: async (q: string) => {
      asked.push(q);
      return results.shift() ?? { ok: true as const, results: [] };
    },
  };
}

test("a playlist uses only ids that search returned in this request", async () => {
  const s = searcher([{ ok: true, results: page(1) }]);
  const box = toolbox(s.search);
  const res = await box.handle("search_song", { query: "90s rock", for_playlist: true });
  assert.equal((res.results as unknown[]).length, 10);
  const out = await box.handle("create_playlist", {
    name: "90s Rock",
    video_ids: [tr(1).id, "madeup00000", tr(2).id, tr(1).id],
  });
  assert.equal(out.songs, 2);
  assert.equal(out.ignored_unknown_ids, 1);
  assert.deepEqual(box.result().playlist, { name: "90s Rock", tracks: [tr(1), tr(2)] });
  assert.deepEqual(box.result().actions, []); // a suggestion, never an action that saves
});

test("a playlist with only invented ids is refused", async () => {
  const box = toolbox(searcher([]).search);
  const out = await box.handle("create_playlist", { name: "x", video_ids: ["dQw4w9WgXcQ"] });
  assert.match(String(out.error), /No usable ids/);
  assert.equal(box.result().playlist, undefined);
});

test("only one playlist per request, capped in size, with a safe name", async () => {
  const s = searcher([{ ok: true, results: page(1) }, { ok: true, results: page(11) }, { ok: true, results: page(21) }]);
  const box = toolbox(s.search);
  for (const q of ["a", "b"]) await box.handle("search_song", { query: q, for_playlist: true });
  const ids = page(1, 40).map((t) => t.id);
  await box.handle("create_playlist", { name: "  Line\none\u0007  ", video_ids: ids });
  const pl = box.result().playlist!;
  assert.equal(pl.tracks.length, 20); // two searches give 20 songs
  assert.ok(pl.tracks.length <= PLAYLIST_MAX);
  assert.equal(pl.name, "Line one");
  const again = await box.handle("create_playlist", { name: "Second", video_ids: ids });
  assert.match(String(again.error), /already/);
  const blank = toolbox(searcher([{ ok: true, results: page(1) }]).search);
  await blank.handle("search_song", { query: "x" });
  await blank.handle("create_playlist", { name: 42, video_ids: [tr(1).id] });
  assert.equal(blank.result().playlist!.name, "Puff's mix");
});

test("a single-song search shows 5 results, a playlist search 10", async () => {
  const box = toolbox(searcher([{ ok: true, results: page(1) }, { ok: true, results: page(1) }]).search);
  assert.equal(((await box.handle("search_song", { query: "a" })).results as unknown[]).length, 5);
  assert.equal(((await box.handle("search_song", { query: "a", for_playlist: true })).results as unknown[]).length, 10);
});

test("real searches stop at two per request; cached ones are free but bounded", async () => {
  const cached = { ok: true as const, results: page(1), cached: true };
  const s = searcher([cached, cached, { ok: true, results: page(1) }, { ok: true, results: page(1) }, cached]);
  const box = toolbox(s.search);
  for (let i = 0; i < 6; i++) await box.handle("search_song", { query: `q${i}` });
  assert.equal(MAX_SEARCHES, 2);
  assert.deepEqual(s.asked, ["q0", "q1", "q2", "q3"]); // 2 cached + 2 real, then refused
  assert.equal(box.result().searchNote, "out");
});

test("used-up search is said plainly and the reply says so without Gemini text", async () => {
  const box = toolbox(searcher([{ ok: false, reason: "user_cap" }]).search);
  const r = await box.handle("search_song", { query: "x" });
  assert.match(String(r.error), /YouTube searches.*used up.*not a limit of the AI/);
  const { actions, playlist, searchNote } = box.result();
  assert.match(summarize(actions, playlist, searchNote), /used your YouTube searches.*AI key doesn't change this/);
});

test("summary for a small playlist says few were found and that Save keeps it", () => {
  const text = summarize([], { name: "Mix", tracks: [tr(1), tr(2)] });
  assert.match(text, /only found 2 songs/);
  assert.match(text, /Press Save/);
});

test("bad tool arguments are refused", async () => {
  const box = toolbox(searcher([]).search);
  assert.ok((await box.handle("volume", { level: "loud" })).error);
  assert.ok((await box.handle("volume", { level: Number.NaN })).error);
  assert.ok((await box.handle("control", { command: "delete_playlists" })).error);
  assert.ok((await box.handle("save_playlist", { name: "x" })).error);
  assert.ok((await box.handle("queue", { video_id: { id: "x" } })).error);
  assert.deepEqual(box.result().actions, []);
});

test("readDraft checks the suggestion again in the app", () => {
  const good = { id: "dQw4w9WgXcQ", title: "Song", channel: "C", thumb: "https://i.ytimg.com/vi/x/mq.jpg" };
  assert.deepEqual(readDraft({ name: "Mix", tracks: [good, good, { id: "bad" }, { id: "abcdefghijk" }, null] }), {
    name: "Mix",
    tracks: [good],
  });
  const evil = readDraft({ name: "M", tracks: [{ ...good, thumb: "javascript:alert(1)" }] })!;
  assert.equal(evil.tracks[0].thumb, "");
  assert.equal(readDraft({ name: "M", tracks: [] }), null);
  assert.equal(readDraft({ name: "M", tracks: "x" }), null);
  assert.equal(readDraft(null), null);
  const many = Array.from({ length: 60 }, (_, i) => ({ ...good, id: `id${String(i).padStart(9, "0")}` }));
  assert.equal(readDraft({ name: "", tracks: many })!.tracks.length, PLAYLIST_MAX);
  assert.equal(readDraft({ name: "", tracks: many })!.name, "Puff's mix");
});

test("runGemini returns the playlist suggestion with a reply", async () => {
  const call = (name: string, args: Record<string, unknown>) => ({ functionCall: { name, args } });
  const turn = (...parts: object[]): GeminiResult => ({ candidates: [{ content: { parts: parts as never } }] });
  const script = [
    turn(call("search_song", { query: "90s rock hits", for_playlist: true }), call("search_song", { query: "90s grunge", for_playlist: true })),
    turn(call("create_playlist", { name: "90s Rock", video_ids: page(1, 15).map((t) => t.id) })),
    turn(),
  ];
  const s = searcher([{ ok: true, results: page(1) }, { ok: true, results: page(11) }]);
  const ctx = { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" as const };
  const out = await runGemini("make me a 90s rock playlist", ctx, { call: async () => script.shift()!, search: s.search });
  assert.equal(out.playlist?.tracks.length, 15);
  assert.deepEqual(out.actions, []);
  assert.match(out.reply, /“90s Rock”.*Press Save/);
});
