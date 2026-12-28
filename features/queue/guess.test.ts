import { test } from "node:test";
import assert from "node:assert/strict";
import type { Follow } from "@/shared/lib/types";
import { guess } from "./guess.ts";
import type { Library } from "./mine.ts";

const t = (id: string, channel: string) => ({ id, title: "Song", channel, thumb: "" });
const played = (...channels: string[]): Library => ({
  likes: [],
  playlists: [],
  history: channels.map((channel, i) => ({ track: t("v" + i, channel), at: 1 })),
});
const follow = (name: string, following = true): Follow => ({ id: name, name, thumb: "", following, updatedAt: 1 });
const texts = (typed: string, past: string[], library = played(), follows: Follow[] = []) =>
  guess(typed, past, library, follows).map((g) => `${g.kind}: ${g.text}`);

test("an empty field shows the five newest searches and no artists", () => {
  assert.deepEqual(texts(" ", ["a", "b", "c", "d", "e", "f"], played("Adele")), ["a", "b", "c", "d", "e"].map((x) => "past: " + x));
});

test("every typed word must start a word, in any order, case or accent", () => {
  const past = ["Beyoncé halo", "halo theme", "shalom"];
  assert.deepEqual(texts("HAL", past), ["past: Beyoncé halo", "past: halo theme"]);
  assert.deepEqual(texts("hal beyonce", past), ["past: Beyoncé halo"]);
  assert.deepEqual(texts("p!n", [], played("P!nk")), ["artist: P!nk"]);
  assert.deepEqual(texts("cup", [], played("Cup of Joe", "Hiccup")), ["artist: Cup of Joe"]);
});

test("followed artists come first, then those with the most songs", () => {
  const library = played("Ana", "Abe", "Abe", "Amy");
  assert.deepEqual(texts("a", [], library, [follow("Amy"), follow("Ann", false)]), ["artist: Amy", "artist: Abe", "artist: Ana"]);
});

test("a Topic channel is the artist, and each artist shows once", () => {
  assert.deepEqual(texts("nf", ["NF songs"], played("NF Real", "NF Real - Topic", "nf real")), ["past: NF songs", "artist: NF Real"]);
  assert.deepEqual(texts("la", ["lany"], played("LANY")), ["past: lany"]);
});

test("songs that are not liked anymore and deleted playlists don't count, and neither does a song without details", () => {
  const library: Library = {
    likes: [{ track: t("a", "Ana"), liked: false, updatedAt: 1 }],
    playlists: [{ id: "p", name: "P", tracks: [t("b", "Abe")], deleted: true }],
    history: [{ track: t("c", ""), at: 1 }],
  };
  assert.deepEqual(texts("a", [], library), []);
});

test("five at most, with room for two artists", () => {
  const past = ["a1", "a2", "a3", "a4", "a5", "a6"];
  assert.deepEqual(texts("a", past), past.slice(0, 5).map((x) => "past: " + x));
  assert.deepEqual(texts("a", past, played("Abe", "Ana", "Amy")), ["past: a1", "past: a2", "past: a3", "artist: Abe", "artist: Ana"]);
  assert.equal(texts("a", ["a1"], played("Abe", "Ana", "Amy", "Ann", "Ash")).length, 5);
});

test("what is already typed, a link and signs alone predict nothing", () => {
  assert.deepEqual(texts("LANY", ["lany"], played("LANY")), []);
  assert.deepEqual(texts("https://youtu.be/dQw4w9WgXcQ", ["https youtu be dQw4w9WgXcQ"]), []);
  assert.deepEqual(texts("?!", ["a"], played("Abe")), []);
});
