import { test } from "node:test";
import assert from "node:assert/strict";
import type { Track } from "@/shared/lib/types";
import { countryOf, makePopular, playable } from "./popular.ts";

const vid = (n: number) => String(n).padStart(11, "v");
const item = (n: number, more: object = {}) => ({ id: vid(n), snippet: { title: `Song ${n}`, channelTitle: "A" }, ...more });

test("the host says which country, and anything else means the United States", () => {
  assert.equal(countryOf(new Headers({ "x-vercel-ip-country": "PH" })), "PH");
  for (const bad of ["", "ph", "PHL", "P1", "PH&key=1"]) assert.equal(countryOf(new Headers({ "x-vercel-ip-country": bad })), "US");
  assert.equal(countryOf(new Headers()), "US");
});

test("only songs that can play here, in YouTube's order", () => {
  const songs = playable(
    {
      items: [
        item(1, { status: { embeddable: false } }),
        item(2, { status: { madeForKids: true } }),
        item(3, { contentDetails: { regionRestriction: { blocked: ["US", "PH"] } } }),
        item(4, { contentDetails: { regionRestriction: { allowed: ["US"] } } }),
        item(5, { contentDetails: { contentRating: { ytRating: "ytAgeRestricted" } } }),
        { ...item(6), snippet: { title: "Radio", liveBroadcastContent: "live" } },
        item(9),
        item(8, { status: { embeddable: true }, contentDetails: { regionRestriction: { allowed: ["PH"] } } }),
        item(7, { contentDetails: { regionRestriction: { blocked: ["US"] } } }),
      ],
    },
    "PH",
    77,
  );
  assert.deepEqual(songs.map((t) => [t.id, t.checked]), [[vid(9), 77], [vid(8), 77], [vid(7), 77]]);
  assert.equal(playable({ items: Array.from({ length: 50 }, (_, i) => item(i)) }, "PH", 0).length, 10);
  assert.deepEqual(playable({}, "PH", 0), []);
});

test("the list loads when somebody looks, once an hour, and a failure waits five minutes", async () => {
  let time = 0;
  let asks = 0;
  let fail = true;
  const list = makePopular(async () => {
    asks++;
    if (fail) throw new Error("away");
    return [{ id: vid(asks) } as Track];
  }, () => time);
  let told = 0;
  const look = async () => {
    const off = list.on(() => told++);
    await new Promise((r) => setImmediate(r));
    off();
  };
  assert.deepEqual([asks, list.get()], [0, null], "null until the first answer");
  await Promise.all([look(), look()]);
  assert.deepEqual([asks, list.get(), told], [1, [], 2]);
  await look();
  assert.equal(asks, 1);
  fail = false;
  time = 5 * 60 * 1000;
  await look();
  assert.deepEqual([asks, list.get()?.[0].id], [2, vid(2)]);
  fail = true;
  time += 60 * 60 * 1000;
  await look();
  assert.deepEqual([asks, list.get()?.[0].id], [3, vid(2)], "a failure keeps the old songs");
});
