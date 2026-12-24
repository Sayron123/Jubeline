import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVideos } from "./youtube.ts";

test("a channel's name stays as YouTube gives it", () => {
  const snippet = { title: "Song", channelTitle: "Artist - Topic", thumbnails: {} };
  assert.equal(parseVideos({ items: [{ id: "aaaaaaaaaaa", snippet }] })[0].channel, "Artist - Topic");
});
