import { test } from "node:test";
import assert from "node:assert/strict";
import { mine, type Library } from "./mine.ts";

const t = (id: string, title: string, channel = "Someone") => ({ id, title, channel, thumb: "" });
const played = (...tracks: ReturnType<typeof t>[]): Library => ({
  likes: [],
  playlists: [],
  history: tracks.map((track) => ({ track, at: 1 })),
});
const ids = (q: string, library: Library) => mine(q, library).map((x) => x.id);

test("every word must be in the title or channel, in any order, case or accent", () => {
  const library = played(t("a", "Halo", "Beyoncé"), t("b", "Halo Theme", "Orchestra"), t("c", "Déjà Vu", "Beyoncé"));
  assert.deepEqual(ids("beyonce HALO", library), ["a"]);
  assert.deepEqual(ids("deja  vu", library), ["c"]);
  assert.deepEqual(ids("halo nothing", library), []);
});

test("likes come first, then playlists and history, each song once and at most three", () => {
  const library: Library = {
    likes: [{ track: t("like", "Song"), liked: true, updatedAt: 1 }],
    playlists: [{ id: "p", name: "P", tracks: [t("list", "Song"), t("like", "Song")] }],
    history: [t("like", "Song"), t("old", "Song"), t("older", "Song")].map((track) => ({ track, at: 1 })),
  };
  assert.deepEqual(ids("song", library), ["like", "list", "old"]);
});

test("a song that is no longer liked and a deleted playlist don't match", () => {
  const library: Library = {
    likes: [{ track: t("a", "Song"), liked: false, updatedAt: 1 }],
    playlists: [{ id: "p", name: "P", tracks: [t("b", "Song")], deleted: true }],
    history: [],
  };
  assert.deepEqual(ids("song", library), []);
});

test("one letter, nothing or a link matches nothing", () => {
  const library = played(t("dQw4w9WgXcQ", "A song"));
  for (const q of ["", " a ", "https://youtu.be/dQw4w9WgXcQ"]) assert.deepEqual(ids(q, library), []);
});

test("a title as long as a video ID is still found", () => {
  assert.deepEqual(ids("Radioactive", played(t("a", "Radioactive", "Imagine Dragons"))), ["a"]);
});
