import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBasic } from "./basic.ts";

const cmd = (t: string) => {
  const r = parseBasic(t);
  return r && r.type === "control" ? r.command : r;
};

test("playback commands", () => {
  assert.equal(cmd("next"), "next");
  assert.equal(cmd("Skip this song!"), "next");
  assert.equal(cmd("play the next song"), "next");
  assert.equal(cmd("Puff, pause"), "pause");
  assert.equal(cmd("stop"), "pause");
  assert.equal(cmd("play"), "resume");
  assert.equal(cmd("go back"), "previous");
  assert.equal(cmd("shuffle"), "shuffle_on");
  assert.equal(cmd("shuffle off"), "shuffle_off");
  assert.equal(cmd("repeat"), "repeat_all");
  assert.equal(cmd("repeat song"), "repeat_one");
  assert.equal(cmd("repeat off"), "repeat_off");
  assert.equal(cmd("clear the queue"), "clear_queue");
  assert.equal(cmd("could you pause please"), "pause");
});

test("volume commands", () => {
  assert.deepEqual(parseBasic("louder"), { type: "volume", delta: 15, reply: "Louder." });
  assert.deepEqual(parseBasic("turn it down"), { type: "volume", delta: -15, reply: "Quieter." });
  assert.deepEqual(parseBasic("volume 40"), { type: "volume", set: 40, reply: "Volume at 40." });
  assert.deepEqual(parseBasic("set volume to 250%"), { type: "volume", set: 100, reply: "Volume at 100." });
  assert.equal((parseBasic("mute") as { set: number }).set, 0);
});

test("play and queue a song", () => {
  assert.deepEqual(parseBasic("play Blinding Lights"), { type: "song", query: "blinding lights", mode: "now" });
  assert.deepEqual(parseBasic("Play something chill"), { type: "song", query: "something chill", mode: "now" });
  assert.deepEqual(parseBasic("queue Levitating please"), { type: "song", query: "levitating", mode: "queue" });
  assert.deepEqual(parseBasic("add lofi beats to the queue"), { type: "song", query: "lofi beats", mode: "queue" });
});

test("anything else is not a basic command", () => {
  assert.equal(parseBasic("what's the weather"), null);
  assert.equal(parseBasic(""), null);
  assert.equal(parseBasic("x".repeat(300)), null);
});

const now = (query: string) => ({ type: "song", query, mode: "now" });
const later = (query: string) => ({ type: "song", query, mode: "queue" });

test("polite song requests", () => {
  assert.deepEqual(parseBasic("Hello, can you play um End of the World by Doomsday?"), now("end of the world by doomsday"));
  assert.deepEqual(parseBasic("please play Levitating"), now("levitating"));
  assert.deepEqual(parseBasic("can you please play Levitating"), now("levitating"));
  assert.deepEqual(parseBasic("could you put on Levitating, please?"), now("levitating"));
  assert.deepEqual(parseBasic("Hey Puff, um, would you play uh... Levitating for me"), now("levitating"));
  assert.deepEqual(parseBasic("queue Levitating please"), later("levitating"));
  assert.deepEqual(parseBasic("ok can you add Levitating to the queue please"), later("levitating"));
});

test("titles stay whole", () => {
  assert.deepEqual(parseBasic("play Please Please Please"), now("please please please"));
  assert.deepEqual(parseBasic("can you play Please Please Please?"), now("please please please"));
  assert.deepEqual(parseBasic("play Can You Feel the Love Tonight"), now("can you feel the love tonight"));
  assert.deepEqual(parseBasic("could you play Can You Feel the Love Tonight please"), now("can you feel the love tonight"));
  assert.deepEqual(parseBasic("play Just the Way You Are"), now("just the way you are"));
  assert.deepEqual(parseBasic("play Like a Prayer"), now("like a prayer"));
  assert.deepEqual(parseBasic("play Hey Jude"), now("hey jude"));
});

test("questions and anything else the AI handles today stay with the AI", () => {
  for (const t of [
    "what song is playing?",
    "do you play music?",
    "why did you play that",
    "hello, how are you",
    "Please Please Please",
    "Can You Feel the Love Tonight",
    "Hey Jude",
    "hello, can you pause",
    "so, skip this song",
    "hi, can you play the next song",
    "can you put on shuffle",
    "put on the next song please",
  ]) {
    assert.equal(parseBasic(t), null, t);
  }
});
