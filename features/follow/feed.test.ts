import { test } from "node:test";
import assert from "node:assert/strict";
import { makeFeed, type Answer } from "./feed.ts";

const news = (id: string) => ({ artist: { id, name: id, thumb: "" }, videos: [], checked: 0 });
const names = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `a${from + i}`);

test("artists load ten at a time, once an hour", async () => {
  const asked: number[] = [];
  let time = 0;
  const feed = makeFeed(async (ids) => (asked.push(ids.length), { results: ids.map(news) }), () => time);
  let told = 0;
  const off = feed.on(() => told++);
  await feed.want(names(23));
  assert.deepEqual(asked, [10, 10, 3]);
  assert.deepEqual([feed.get().news.size, feed.get().busy, feed.get().problem], [23, false, ""]);
  assert.ok(told >= 4, "each part shows as soon as it is there");
  off();
  await feed.want(names(24));
  assert.deepEqual(asked, [10, 10, 3, 1], "only the new one");
  time = 60 * 60 * 1000;
  await feed.want(names(1));
  assert.equal(asked.length, 5);
});

test("a failure stops, says why, keeps what is there and can be tried again", async () => {
  let reply = async (ids: string[]): Promise<Answer> => ({ results: ids.slice(0, 4).map(news), message: "Limit" });
  let asks = 0;
  const feed = makeFeed((ids) => (asks++, reply(ids)));
  await feed.want(names(15));
  assert.deepEqual([asks, feed.get().news.size, feed.get().problem, feed.get().busy], [1, 4, "Limit", false]);
  reply = async () => { throw new Error(); };
  await feed.want(names(15));
  assert.match(feed.get().problem, /Couldn’t load/);
  await feed.want(names(4));
  assert.equal(feed.get().problem, "", "nothing is missing anymore");
  reply = async (ids) => ({ results: ids.map(news) });
  await feed.want(names(15));
  assert.deepEqual([feed.get().news.size, feed.get().problem], [15, ""]);
});

test("an artist followed while others load is loaded too, without a second request at the same time", async () => {
  let open = 0;
  const feed = makeFeed(async (ids) => {
    assert.equal(++open, 1);
    await null;
    open--;
    return { results: ids.map(news) };
  });
  const first = feed.want(names(12));
  await feed.want(names(30));
  await first;
  assert.equal(feed.get().news.size, 30);
});
