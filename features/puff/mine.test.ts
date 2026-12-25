import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutMine, library, lookUp, readLibrary, LIST_MAX } from "./mine.ts";
import { runGemini, type GeminiResult } from "./ai.ts";
import { askOwn } from "./own.ts";
import { toolbox } from "./tools.ts";
import { CASES, SEARCH_RESULTS, SONGS, grade } from "./score-set.ts";

const track = (n: number) => ({ id: `t${String(n).padStart(10, "0")}`, title: `Song ${n}`, channel: "Band", thumb: "" });
const many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => track(from + i));
const noSearch = async () => assert.fail("searched");

test("songs are sent only with messages about them", () => {
  for (const c of CASES) assert.equal(aboutMine(c.say, ["Gym", "Pinoy"]), c.mine, c.say);
  assert.equal(aboutMine("play Bohemian Rhapsody", ["Rhapsody"]), false);
  assert.equal(aboutMine("open the Rhapsody playlist", ["Rhapsody"]), true);
  assert.equal(aboutMine("next", ["", " "]), false);
});

test("the lists are newest first, without unliked songs, repeats or deleted playlists", () => {
  const lib = library(
    "from my trip playlist",
    [{ track: track(1), liked: true, updatedAt: 1 }, { track: track(2), liked: false, updatedAt: 3 }, { track: track(3), liked: true, updatedAt: 2 }],
    [{ track: track(1), at: 1 }, { track: track(4), at: 5 }, { track: track(1), at: 9 }],
    [{ id: "a", name: "Gym", tracks: many(2) }, { id: "b", name: "Gone", tracks: many(2), deleted: true }, { id: "c", name: "Trip", tracks: many(1) }],
  );
  assert.deepEqual(lib.likes.map((t) => t.title), ["Song 3", "Song 1"]);
  assert.deepEqual(lib.history.map((t) => t.title), ["Song 1", "Song 4"]);
  assert.deepEqual(lib.playlists.map((l) => l.name), ["Trip", "Gym"]);
});

test("a big library stays small, and the playlist you named is whole", () => {
  const lists = Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, name: `List number ${i}.`, tracks: many(150, i * 1000) }));
  const lib = library("a playlist from List number 59.", many(500).map((t, i) => ({ track: t, liked: true, updatedAt: i })), [], lists);
  assert.equal(lib.likes.length, LIST_MAX);
  assert.equal(lib.playlists[0].name, "List number 59.");
  assert.equal(lib.playlists[0].tracks.length, LIST_MAX);
  assert.equal(lib.playlists.length, 30);
  assert.equal(lib.playlists.reduce((n, l) => n + l.tracks.length, 0), 300);
  assert.deepEqual(readLibrary(JSON.parse(JSON.stringify(lib))), lib);
});

test("a playlist that did not fit is never called empty", () => {
  const lists = Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, name: `Mix ${i}`, tracks: many(100, i * 1000) }));
  const sent = readLibrary(JSON.parse(JSON.stringify(library("songs from my playlists", [], [], [...lists, { id: "e", name: "Nothing", tracks: [] }]))));
  assert.match((lookUp(sent, "playlist", "Mix 5") as { error: string }).error, /has songs/);
  assert.match((lookUp(sent, "playlist", "Nothing") as { error: string }).error, /is empty/);
  const voice = library("", [], [], lists);
  assert.ok(lists.every((l) => "songs" in lookUp(voice, "playlist", l.name)));
});

test("controlling the player sends no songs", () => {
  for (const say of ["Turn my music down", "pause my music", "skip my song", "hinaan mo ang music ko"]) assert.equal(aboutMine(say), false, say);
  for (const say of ["shuffle my songs", "stop this and play my likes", "skip to my Gym playlist"]) assert.equal(aboutMine(say), true, say);
});

test("the server reads the lists as untrusted", () => {
  for (const bad of [undefined, null, "x", 5]) assert.equal(readLibrary(bad), undefined);
  assert.deepEqual(readLibrary({ likes: "no", history: [null, 5, { id: "short", title: "x" }], playlists: [null, { name: 5 }, { name: "A", tracks: {} }] }), {
    likes: [], history: [], playlists: [{ name: "A", tracks: [] }],
  });
  const flood = readLibrary({ likes: many(5000), playlists: Array.from({ length: 500 }, (_, i) => ({ name: "x".repeat(999), tracks: many(500, i * 1000) })) })!;
  assert.equal(flood.likes.length, LIST_MAX);
  assert.equal(flood.playlists.length, 30);
  assert.equal(flood.playlists[0].name.length, 80);
  assert.equal(flood.playlists.reduce((n, l) => n + l.tracks.length, 0), 300);
});

test("my_music answers with one list, or says plainly what is missing", () => {
  assert.deepEqual(lookUp(SONGS, "likes", ""), { songs: SONGS.likes });
  assert.deepEqual(lookUp(SONGS, "playlist", "gym"), { songs: SONGS.playlists[0].tracks });
  assert.deepEqual(lookUp(SONGS, "playlist", "sunday"), { songs: SONGS.playlists[1].tracks });
  const none = lookUp(SONGS, "playlist", "");
  assert.ok("error" in none && none.playlists?.join() === "Gym,Sunday Morning,Pinoy");
  assert.match((lookUp({ likes: [], history: [], playlists: [] }, "likes", "") as { error: string }).error, /empty/);
  assert.match((lookUp(undefined, "likes", "") as { error: string }).error, /not here/);
  assert.ok("error" in lookUp(SONGS, "everything", ""));
});

test("a playlist can only hold songs from the list Puff opened", async () => {
  const box = toolbox(noSearch, SONGS);
  assert.ok((await box.handle("create_playlist", { name: "x", video_ids: [SONGS.likes[0].id] })).error);
  await box.handle("my_music", { from: "history" });
  const out = await box.handle("create_playlist", { name: "Mine", video_ids: [SONGS.history[0].id, SONGS.likes[0].id] });
  assert.deepEqual([out.songs, out.ignored_unknown_ids], [1, 1]);
  assert.deepEqual(box.result().playlist?.tracks, [SONGS.history[0]]);
});

test("Gemini gets only the list it asked for, and no search is used", async () => {
  const sent: string[] = [];
  const steps = [
    { name: "my_music", args: { from: "history" } },
    { name: "create_playlist", args: { name: "OPM", video_ids: SONGS.history.slice(0, 3).map((t) => t.id) } },
    null,
  ];
  const out = await runGemini("Playlist of the Filipino songs from my history", { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" }, {
    mine: SONGS,
    search: noSearch,
    call: async (body) => {
      sent.push(JSON.stringify(body.contents));
      const step = steps.shift();
      return { candidates: [{ content: { parts: step ? [{ functionCall: step }] : [{ text: "Here it is." }] } }] } as GeminiResult;
    },
  });
  assert.equal(out.playlist?.tracks.length, 3);
  assert.ok(!sent[0].includes("Tadhana"), "nothing before it asks");
  assert.ok(sent[1].includes("Tadhana") && !sent[2].includes("Weightless"));
});

test("the score sees right and wrong answers", () => {
  const likes = CASES[0];
  const calm = CASES[1];
  const list = (tracks: typeof SEARCH_RESULTS) => ({ actions: [], playlist: { name: "x", tracks } });
  assert.equal(grade(likes, list(SONGS.likes), 0), "");
  assert.match(grade(likes, list(SONGS.likes), 1), /searches/);
  assert.match(grade(likes, list(SEARCH_RESULTS), 0), /chose New song 1/);
  assert.match(grade(calm, list(SONGS.likes), 0), /Metallica|Sandman/);
  assert.match(grade(likes, { actions: [] }, 0), /did nothing/);
  assert.equal(CASES.length, 20);
});

test("your own AI service gets the same list, and playing from it uses no search", async () => {
  const sent: string[] = [];
  const steps = [{ name: "my_music", args: { from: "likes" } }, { name: "play", args: { video_id: SONGS.likes[0].id } }, null];
  const out = await askOwn(
    { prov: "compat", url: "http://localhost:11434/v1", model: "m", amodel: "", tone: "friendly", lang: "" } as Parameters<typeof askOwn>[0],
    "play something calm from my likes",
    { playing: false, title: "", channel: "", queueLength: 0, volume: 70, shuffle: false, repeat: "off" },
    {
      mine: SONGS,
      search: noSearch,
      readKey: async () => "",
      gemini: async () => assert.fail("asked our server"),
      fetch: async (_url, init) => {
        sent.push(String(init.body));
        const step = steps.shift();
        const message = step
          ? { role: "assistant", content: null, tool_calls: [{ id: "1", type: "function", function: { name: step.name, arguments: JSON.stringify(step.args) } }] }
          : { role: "assistant", content: "Enjoy." };
        return Response.json({ choices: [{ finish_reason: step ? "tool_calls" : "stop", message }] });
      },
    },
  );
  assert.deepEqual(out.actions, [{ type: "play", track: SONGS.likes[0] }]);
  assert.ok(!sent[0].includes("Weightless") && sent[1].includes("Weightless") && !sent[1].includes("Tadhana"));
});
