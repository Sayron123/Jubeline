import test from "node:test";
import assert from "node:assert/strict";
import { BATCH, FRESH_MS, due, gone, kidsIn, newest, renew, swap, uneven, type Songs } from "./fresh.ts";
import { mergeHistory, mergePlaylists } from "./merge.ts";
import type { Track } from "@/shared/lib/types";

const NOW = 1_800_000_000_000;
const id = (n: number) => String(n).padStart(11, "v");
const song = (n: number, checked?: number, title = "old"): Track => ({ id: id(n), title, channel: "c", thumb: "", ...(checked && { checked }) });
const songs = (part: Partial<Songs>): Songs => ({ queue: [], playlists: [], likes: [], history: [], ...part });
const known = (...list: Track[]) => new Map(list.map((t) => [t.id, t]));

test("songs are asked about well before YouTube's 30 days are over, and not sooner than needed", () => {
  assert.ok(FRESH_MS < 30 * 24 * 60 * 60 * 1000);
  const queue = [song(1), song(2, NOW - FRESH_MS), song(3, NOW - FRESH_MS + 1), song(4, NOW)];
  assert.deepEqual(due(songs({ queue }), NOW), [id(1), id(2)]);
});

test("every list counts, a song is asked about once, and one request has at most 50", () => {
  const all = songs({
    queue: [song(1)],
    playlists: [{ id: "p", name: "p", tracks: [song(1), song(2)] }],
    likes: [{ track: song(3), liked: false, updatedAt: 1 }],
    history: [{ track: song(4), at: 1 }],
  });
  assert.deepEqual(due(all, NOW).sort(), [1, 2, 3, 4].map(id));
  assert.equal(due(songs({ queue: Array.from({ length: 120 }, (_, i) => song(i)) }), NOW).length, BATCH);
});

test("a song that one list knows well is not asked about again for another", () => {
  const all = songs({ queue: [song(1, NOW, "new")], history: [{ track: song(1), at: 1 }] });
  assert.deepEqual(due(all, NOW), []);
  assert.equal(uneven(all), true);
  const after = { ...all, ...renew(all, newest(all)) };
  assert.equal(after.history[0].track.title, "new");
  assert.equal(uneven(after), false);
});

test("lists without a change stay the same objects, so nothing is saved or sent for them", () => {
  const all = songs({ playlists: [{ id: "a", name: "a", tracks: [song(1)], updatedAt: 5 }, { id: "b", name: "b", tracks: [song(2)], updatedAt: 5 }] });
  const next = renew(all, known(song(1, NOW, "new")));
  assert.equal(next.playlists[1], all.playlists[1]);
  assert.equal(next.likes, all.likes);
  assert.deepEqual([next.playlists[0].tracks[0].title, next.playlists[0].updatedAt], ["new", 6]);
});

test("a refresh reaches other devices, but never beats a change made there", () => {
  const before = { id: "a", name: "a", tracks: [song(1)], updatedAt: 1000 };
  const [mine] = renew(songs({ playlists: [before] }), known(song(1, NOW, "new"))).playlists;
  assert.equal(mergePlaylists([before], [mine])[0].tracks[0].title, "new");
  const edited = { ...before, name: "renamed there", updatedAt: 1500 };
  assert.equal(mergePlaylists([mine], [edited])[0].name, "renamed there");
});

test("joining two histories keeps the newest details, whichever side has them", () => {
  const old = [{ track: song(1), at: 7 }];
  const fresh = [{ track: song(1, NOW, "new"), at: 7 }];
  for (const joined of [mergeHistory(old, fresh), mergeHistory(fresh, old)]) {
    assert.equal(joined.length, 1);
    assert.deepEqual([joined[0].track.title, joined[0].at], ["new", 7]);
  }
});

test("of a video YouTube no longer has, only the id is kept", () => {
  const track = swap(known(gone(id(1), NOW)))(song(1, NOW - FRESH_MS, "Secret title"));
  assert.equal(track.id, id(1));
  assert.doesNotMatch(JSON.stringify(track), /Secret|"c"/);
});

test("a video that turns out to be made for kids leaves the history, and stays where the person put it", () => {
  const all = songs({ likes: [{ track: song(1), liked: true, updatedAt: 1 }], history: [{ track: song(1), at: 2 }, { track: song(2), at: 1 }] });
  const found = known({ ...song(1, NOW), kids: true }, song(2, NOW));
  const next = renew(all, found);
  assert.deepEqual(next.history.map((h) => h.track.id), [id(2)]);
  assert.equal(next.likes[0].track.kids, true);
  assert.deepEqual(kidsIn(all.history, found), [id(1)]);
});
