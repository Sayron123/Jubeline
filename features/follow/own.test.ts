import test from "node:test";
import assert from "node:assert/strict";
import { aged, followOf, linkTopic, ownChannels, sameName } from "./own.ts";
import { mergeFollows, readFollows, setFollow } from "./follow.ts";
import type { Follow, Track } from "@/shared/lib/types";

const id = (n: number) => "UC" + String(n).padStart(22, "0");
const song = (channel: string, n?: number): Track => ({ id: channel + n, title: "A song", channel, thumb: "", ...(n !== undefined && { channelId: id(n) }) });
const follow = (name: string, n: number, following = true): Follow => ({ id: id(n), name, thumb: "", following, updatedAt: 1 });

test("the same artist under the names YouTube channels have", () => {
  for (const name of ["GDEE", "gdee", "GDEE Official", "GDEEVEVO", "GDEE Music", "G DEE"]) assert.ok(sameName("GDEE", name), name);
  assert.ok(sameName("Beyoncé", "beyonceVEVO"));
  assert.ok(!sameName("GDEE", "GDEE fans"));
  assert.ok(!sameName("", ""));
});

test("the artist's own channel comes first, each channel once, and no Topic or stranger", () => {
  const found = ownChannels("GDEE", [song("GDEE lyrics", 1), song("GDEE - Topic", 2), song("Someone", 3), song("GDEE", 4), song("GDEE", 4), song("GDEE Live")]);
  assert.deepEqual(found.map((t) => t.channel), ["GDEE", "GDEE lyrics"]);
});

test("a channel from the search is followed with its name, which then ends the search for the artist", () => {
  const list = setFollow([], id(4), true, aged({ ...song("GDEE", 4) }));
  assert.equal(followOf(list, song("GDEE - Topic", 9))?.id, id(4));
  assert.equal(aged({ ...song("GDEE", 4), checked: 5 }).checked, 5, "a known age stays");
});

test("no more than four to choose from, and none for a name without letters", () => {
  assert.equal(ownChannels("BINI", Array.from({ length: 9 }, (_, i) => song("BINI " + i, i))).length, 4);
  assert.deepEqual(ownChannels("NF", [song("Ben Folds", 1), song("NF fans", 2)]), []);
  assert.deepEqual(ownChannels("???", [song("???", 1)]), []);
});

test("a picked channel with another name counts for the Topic song, also after sync, a restart and Unfollow", () => {
  const topic = song("TJ Monterde - Topic", 9);
  const list = linkTopic(setFollow([], id(1), true, song("TJ Monterde Songs", 1), 5), id(1), id(9));
  assert.equal(followOf(list, topic)?.id, id(1));
  assert.equal(followOf(list, song("Someone - Topic", 8)), undefined);

  const remote = [{ ...list[0], topics: undefined, updatedAt: 50 }];
  assert.equal(followOf(mergeFollows(list, remote), topic)?.id, id(1));
  assert.equal(followOf(readFollows(JSON.parse(JSON.stringify(list)), 1e12), topic)?.id, id(1));

  const off = setFollow(list, id(1), false);
  assert.equal(followOf(off, topic), undefined);
  assert.equal(followOf(setFollow(off, id(1), true), topic)?.id, id(1));
});

test("the last pick for a Topic channel wins, also over a channel with the artist's name", () => {
  const list = linkTopic([follow("GDEE", 1), { ...follow("GDEE Live", 2), topics: [id(9)] }, follow("GDEE TV Show", 3)], id(3), id(9));
  assert.deepEqual(list.map((f) => f.topics), [undefined, [], [id(9)]]);
  assert.equal(followOf(list, song("GDEE - Topic", 9))?.id, id(3));
  assert.deepEqual(readFollows([{ ...list[2], topics: ["bad", 7, id(9)] }])[0].topics, [id(9)]);
});

test("a Topic song counts as followed once the artist's own channel is", () => {
  assert.equal(followOf([follow("GDEE Official", 1)], song("GDEE - Topic", 9))?.id, id(1));
  assert.equal(followOf([follow("GDEE", 1, false)], song("GDEE - Topic", 9)), undefined);
  assert.equal(followOf([follow("GDEE", 1)], song("GDEE", 7)), undefined, "another channel with the same name");
  assert.equal(followOf([follow("", 1)], song("Someone", 1))?.id, id(1));
  assert.equal(followOf([follow("", 1)], song("Someone")), undefined);
});
