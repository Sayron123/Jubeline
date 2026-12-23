import { test } from "node:test";
import assert from "node:assert/strict";
import { PLIST_MAX, addNewList, freeName, addSongs, addedNote, dropList, dropSong, editList, makeList, pickNew } from "./folder.ts";
import { UUID, mergePlaylists, toUpload } from "./merge.ts";
import type { Plist, Track } from "@/shared/lib/types";

const t = (id: string): Track => ({ id, title: id, channel: "c", thumb: "" });
const pl = (id: string, tracks: Track[], updatedAt?: number): Plist => ({ id, name: id, tracks, updatedAt });
const ids = (all: Plist[], id: string) => all.find((p) => p.id === id)!.tracks.map((x) => x.id);

test("a playlist can start empty and get songs later", () => {
  const made = makeList("  Focus ", [], 5);
  assert.equal(made.name, "Focus");
  assert.match(made.id, UUID); // sync skips any other kind of id
  assert.deepEqual(made.tracks, []);
  assert.deepEqual(ids(addSongs([made], made.id, [t("a")]), made.id), ["a"]);
});

test("adding skips songs already there and leaves other playlists alone", () => {
  const all = [pl("one", [t("a"), t("b")], 1), pl("two", [], 1)];
  const next = addSongs(all, "one", [t("b"), t("c"), t("c")], 9);
  assert.deepEqual(ids(next, "one"), ["a", "b", "c"]);
  assert.equal(next[1], all[1]);
});

test("adding only duplicates changes nothing, so nothing uploads", () => {
  const all = [pl("one", [t("a")], 1)];
  assert.equal(addSongs(all, "one", [t("a")], 9), all);
  assert.equal(addSongs(all, "gone", [t("a")], 9), all);
});

test("saving a queue keeps each song once", () => {
  assert.deepEqual(makeList("Q", [t("a"), t("b"), t("a")]).tracks.map((x) => x.id), ["a", "b"]);
});

test("the message says what was added and what was skipped", () => {
  const one = pl("Mix", [t("a")]);
  assert.equal(addedNote(one, [t("b")]), "Added to “Mix”.");
  assert.equal(addedNote(one, [t("a")]), "Already in “Mix”.");
  assert.equal(addedNote(one, [t("a"), t("b"), t("c")]), "Added 2 songs to “Mix”. Skipped 1 already there.");
  assert.equal(addedNote(one, [t("a"), t("a")]), "All of these songs are already in “Mix”.");
});

test("a playlist stops at the size the database accepts", () => {
  const full = pl("Big", Array.from({ length: PLIST_MAX - 1 }, (_, i) => t("v" + i)));
  assert.equal(pickNew(full.tracks, [t("a"), t("b")]).over, 1);
  assert.equal(addSongs([full], "Big", [t("a"), t("b")])[0].tracks.length, PLIST_MAX);
  assert.match(addedNote(full, [t("a"), t("b")]), /full/);
});

test("removing takes out one position only, even in an old list with repeats", () => {
  assert.deepEqual(ids(dropSong([pl("one", [t("a"), t("b"), t("a")])], "one", 0), "one"), ["b", "a"]);
});

test("a change wins over the copy it was made from, even when this device's clock is behind", () => {
  const remote = [pl("one", [t("a")], 5000)];
  const local = editList(remote, "one", () => ({ name: "New name" }), 100);
  const merged = mergePlaylists(local, remote);
  assert.equal(merged[0].name, "New name");
  assert.equal(toUpload(merged, remote, (p) => p.id).length, 1);
});

test("a deleted playlist stays deleted after sync", () => {
  const remote = [pl("one", [t("a")], 5)];
  const merged = mergePlaylists(dropList(remote, "one", 6), remote);
  assert.equal(merged[0].deleted, true);
  assert.deepEqual(merged[0].tracks, []);
});

test("a taken name gets a number, compared without case; deleted playlists free their names", () => {
  const all = [pl("a", []), pl("b", []), { ...pl("c", []), name: "Gone", deleted: true }];
  all[0].name = "90s Rock";
  all[1].name = "90s rock (2)";
  assert.equal(freeName(all, "90s Rock"), "90s Rock (3)");
  assert.equal(freeName(all, "  Chill "), "Chill");
  assert.equal(freeName(all, "Gone"), "Gone");
  assert.equal(freeName(all, ""), "Untitled");
  const long = "x".repeat(60);
  const taken = [{ ...pl("d", []), name: long }];
  const next = freeName(taken, long);
  assert.equal(next.length, 60);
  assert.ok(next.endsWith(" (2)"));
});

test("adding a suggested playlist never changes an existing one", () => {
  const old = { ...pl("a", [t("s1")], 3), name: "Mix" };
  const before = JSON.stringify(old);
  const r = addNewList([old], "Mix", [t("s2"), t("s2"), t("s3")], 9);
  assert.equal(JSON.stringify(r.all[0]), before);
  assert.equal(r.all.length, 2);
  assert.equal(r.made.name, "Mix (2)");
  assert.deepEqual(r.made.tracks.map((x) => x.id), ["s2", "s3"]);
  assert.match(r.made.id, UUID);
});
