import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KEEP_MS, bare, tooOld } from "./age.ts";
import { newest, uneven } from "./fresh.ts";
import { historyKey, historyToSend, historyWaits } from "./merge.ts";
import { pushLikes, pushPlaylists } from "./sync.ts";
import type { Track } from "@/shared/lib/types";

const NOW = Date.now();
const song = (id: string, checked?: number): Track => ({ id, title: "Name", channel: "c", thumb: "", ...(checked !== undefined && { checked }) });
const OLD = song("aaaaaaaaaaa", NOW - KEEP_MS);
const OK = song("bbbbbbbbbbb", NOW - 1000);
const NEW = song("ccccccccccc");

test("a song that was never checked has no known age", () => {
  assert.deepEqual([OLD, OK, NEW].map((t) => tooOld(t, NOW)), [true, false, false]);
});

test("a device that was away for weeks does not bring old details back to the server", async () => {
  const sent: Record<string, unknown>[] = [];
  const sb = { from: () => ({ upsert: async (rows: Record<string, unknown>[]) => (sent.push(...rows), { error: null }) }) } as unknown as SupabaseClient;
  await pushPlaylists(sb, [{ id: "00000000-0000-4000-8000-00000000000a", name: "p", tracks: [OLD, OK, NEW], updatedAt: 5 }]);
  await pushLikes(sb, [{ track: OLD, liked: true, updatedAt: 5 }]);
  assert.deepEqual(sent[0].tracks, [bare(OLD.id), OK, NEW]);
  assert.deepEqual(sent[1].track, bare(OLD.id));
});

test("a play with old details waits until YouTube was asked again", () => {
  const h = { track: OLD, at: 1 };
  assert.deepEqual(historyToSend([h], new Map([[historyKey(h), 0]]), NOW), []);
  assert.equal(historyWaits([h], new Map(), NOW), true);
  assert.equal(historyWaits([h], new Map([[historyKey(h), 0]]), NOW), false);
});

test("a cleaned song is not filled in from an old copy in another list", () => {
  const songs = { queue: [OLD], playlists: [], likes: [{ track: bare(OLD.id), liked: true, updatedAt: 1 }], history: [] };
  assert.equal(newest(songs, NOW).size, 0);
  assert.equal(uneven(songs, NOW), false);
});
