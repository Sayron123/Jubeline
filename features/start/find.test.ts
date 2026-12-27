import { test } from "node:test";
import assert from "node:assert/strict";
import { isChannel, type News } from "../follow/news.ts";
import { from, newSongs, often, played, readKinds } from "./find.ts";
import { KINDS, OTHER } from "./kinds.ts";
import type { HistoryItem } from "@/shared/lib/types";

const DAY = 86_400_000;
const NOW = 1000 * DAY;
type Song = [id: string, daysAgo: number, title?: string, secs?: number];
const news = (artist: string, ...songs: Song[]): News => ({
  artist: { id: artist, name: artist, thumb: "" },
  checked: NOW,
  videos: songs.map(([id, ago, title = id, secs = 200]) => ({ track: { id, title, channel: artist, thumb: "" }, at: NOW - ago * DAY, secs })),
});
const ids = (all: News[], heard?: Set<string>) => newSongs(all, heard, NOW).map((v) => v.track.id);

test("every kind has artists with real channel ids, each once", () => {
  assert.equal(new Set(KINDS.map((k) => k.id)).size, KINDS.length);
  for (const { name, artists } of KINDS) {
    assert.ok(artists.length >= 5 && artists.length <= 8, name);
    assert.ok(artists.every(([, id]) => isChannel(id)), name);
    assert.equal(new Set(artists.map(([, id]) => id)).size, artists.length, name);
  }
});

test("saved kinds come back in the page's order, and anything else is left out", () => {
  assert.deepEqual(readKinds('["rock","opm","polka","opm"]'), ["opm", "rock"]);
  for (const bad of [null, "", "{", "5", '{"opm":1}', "null"]) assert.deepEqual(readKinds(bad), []);
});

test("new songs of all artists, newest first, two of each at most", () => {
  assert.deepEqual(ids([news("A", ["a1", 1], ["a2", 2], ["a3", 3]), news("B", ["b1", 0], ["b2", 9])]), ["b1", "a1", "a2", "b2"]);
});

test("songs come before vlogs, teasers and long mixes, which show only for an artist without a song", () => {
  const busy = news("A", ["v", 0, "A Vlog 12"], ["t", 1, "Song (Teaser)"], ["mix", 2, "Radio", 3600], ["song", 3, "Song"]);
  assert.deepEqual(ids([busy]), ["song"]);
  assert.deepEqual(ids([news("B", ["mix", 2, "Two hours of lofi", 7200])]), ["mix"]);
});

test("one song in several versions shows once, as the newest", () => {
  const twice = news("A", ["lyric", 1, "A - Trophy (Lyric Video)"], ["audio", 2, "A - Trophy [Audio]"], ["next", 3, "(Intro)"], ["last", 4, "A - Last"]);
  assert.deepEqual(ids([twice]), ["lyric", "next"]);
});

test("trailers and long talks of a channel that is not about music stay", () => {
  const [other] = OTHER;
  assert.deepEqual(ids([news(other, ["trailer", 0, "Official Trailer"], ["talk", 1, "Episode 9", 9000], ["third", 2])]), ["trailer", "talk"]);
  assert.ok(KINDS.every((k) => k.artists.every(([, id]) => OTHER.has(id) === !!k.other)));
});

test("old songs, songs somebody heard and the same song twice stay out", () => {
  assert.deepEqual(ids([news("A", ["old", 400], ["heard", 1], ["new", 2]), news("B", ["new", 2])], new Set(["heard"])), ["new"]);
});

const play = (id: string, channel = "A", channelId?: string): HistoryItem => ({ track: { id, title: id, channel, thumb: "", channelId }, at: 0 });

test("songs played a lot: the most first, and none while there are few", () => {
  const plays = ["x", "y", "x", "z", "y", "x", "z", "once"].map((id) => play(id));
  assert.deepEqual(often(plays).map((t) => t.id), ["x", "y", "z"]);
  assert.deepEqual(often(plays.slice(0, 5)), []);
});

test("artists played a lot, without YouTube's own channels", () => {
  const plays = [play("1", "A", "UCa"), play("2", "B - Topic", "UCb"), play("3", "A", "UCa"), play("4", "B - Topic", "UCb"), play("5", "C", "UCc"), play("6", "D"), play("7", "D")];
  assert.deepEqual(played(plays), ["UCa"]);
});

test("the rest of the row follows the chosen song", () => {
  const row = [play("1"), play("2"), play("3")].map((h) => h.track);
  assert.deepEqual(from(row, 1).map((t) => t.id), ["2", "3", "1"]);
});
