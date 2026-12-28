import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlaylistItems, parseSearch, parseVideos } from "../player/lib/youtube.ts";
import { ago, isChannel, lengthOf, newestOf, parseChannels, together, topicOf, type News, type Videos } from "./news.ts";

const chan = (n: number) => "UC" + String(n).padStart(22, "c");
const id = (n: number) => String(n).padStart(11, "v");

test("a song knows its channel, and in a playlist that is the video's own and not the playlist maker's", () => {
  const snippet = { title: "Song", channelTitle: "Maker", channelId: chan(1) };
  assert.equal(parseSearch({ items: [{ id: { videoId: id(1) }, snippet }] })[0].channelId, chan(1));
  assert.equal(parseVideos({ items: [{ id: id(1), snippet }] })[0].channelId, chan(1));
  const item = { ...snippet, resourceId: { videoId: id(1) } };
  assert.equal(parsePlaylistItems({ items: [{ snippet: { ...item, videoOwnerChannelId: chan(2) } }] })[0].channelId, chan(2));
  assert.equal("channelId" in parsePlaylistItems({ items: [{ snippet: item }] })[0], false);
  assert.equal("channelId" in parseSearch({ items: [{ id: { videoId: id(1) }, snippet: { ...snippet, channelId: "javascript:1" } }] })[0], false);
});

test("only channel ids pass", () => {
  assert.ok(isChannel(chan(1)));
  for (const bad of ["", "UCshort", chan(1) + "x", id(1), "UU" + chan(1).slice(2), null]) assert.equal(isChannel(bad), false);
});

test("a channel YouTube no longer has is not a failed answer, but a strange answer is", () => {
  assert.equal(parseChannels({ kind: "youtube#channelListResponse" }).size, 0);
  assert.throws(() => parseChannels({}));
  const got = parseChannels({
    items: [{ id: chan(1), snippet: { title: "Tom &amp; Co", thumbnails: { default: { url: "s" }, medium: { url: "m" } } }, contentDetails: { relatedPlaylists: { uploads: "UUx" } } }],
  });
  assert.deepEqual(got.get(chan(1)), { artist: { id: chan(1), name: "Tom & Co", thumb: "m" }, uploads: "UUx" });
});

const video = (n: number, day: number, more: object = {}, status: object = {}) => ({
  id: id(n),
  snippet: { title: `T${n}`, channelTitle: "A", channelId: chan(1), categoryId: "10", publishedAt: `2026-12-${day}T00:00:00Z`, ...more },
  status: { embeddable: true, privacyStatus: "public", ...status },
});
const ids = (json: Videos) => newestOf(json, 5).map((v) => v.track.id);

test("channels YouTube made by itself are known by their name", () => {
  assert.deepEqual(["NF - Topic", "Tom - Jerry - Topic ", "NF", "Topic", "Hot Topic", " - Topic", "NF - Topics"].map(topicOf), ["NF", "Tom - Jerry", "", "", "", "", ""]);
});

test("only music that can play here, newest first", () => {
  const items = [video(1, 10), video(2, 12), video(3, 13, { categoryId: "20" }), video(4, 14, {}, { embeddable: false }), video(5, 15, { liveBroadcastContent: "upcoming" }), video(6, 16, {}, { privacyStatus: "unlisted" })];
  assert.deepEqual(ids({ items }), [id(2), id(1)]);
  assert.deepEqual(newestOf({ items }, 5, true).map((v) => v.track.id), [id(3), id(2), id(1)], "a channel that is not about music");
  const [first] = newestOf({ items }, 5);
  assert.equal(first.track.checked, 5);
  assert.equal(first.at, Date.parse("2026-12-12"));
});

test("a channel without music shows what it has, and at most ten", () => {
  assert.deepEqual(ids({ items: [video(3, 13, { categoryId: "20" })] }), [id(3)]);
  assert.equal(ids({ items: Array.from({ length: 20 }, (_, i) => video(i, 10 + i)) }).length, 10);
  assert.deepEqual(ids({}), []);
});

test("Shorts stay out when there is something longer", () => {
  const long = (n: number, day: number, duration: string) => ({ ...video(n, day), contentDetails: { duration } });
  assert.deepEqual(ids({ items: [long(1, 20, "PT45S"), long(2, 10, "PT3M20S"), video(3, 5)] }), [id(2), id(3)]);
  assert.deepEqual(ids({ items: [long(1, 20, "PT45S")] }), [id(1)]);
  assert.deepEqual(["PT3M25S", "PT1H", "P1DT2S", "PT0S", "", "x", "P", undefined].map(lengthOf), [205, 3600, 86_402, 0, undefined, undefined, undefined, undefined]);
});

test("videos of all artists come in one list, each once", () => {
  const news = (n: number, days: number[]): News => ({ artist: { id: chan(n), name: "", thumb: "" }, checked: 0, videos: newestOf({ items: days.map((d) => video(d, d)) }, 0) });
  assert.deepEqual(together([news(1, [10, 14]), news(2, [12, 14])]).map((v) => v.track.id), [id(14), id(12), id(10)]);
  assert.equal(together([news(1, [10, 14])], 1).length, 1);
});

test("the age of a video is said in words", () => {
  const day = 86_400_000;
  const now = 1000 * day;
  const say = (days: number) => ago(now - days * day, now, "en");
  assert.deepEqual([-1, 0, 1, 3, 7, 30, 31, 364, 365, 800].map(say), ["today", "today", "yesterday", "3 days ago", "last week", "4 weeks ago", "last month", "11 months ago", "last year", "2 years ago"]);
});
