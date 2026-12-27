import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBasic } from "./basic.ts";
import { ideasFor } from "./ideas.ts";
import { aboutMine } from "./mine.ts";

test("an idea shows only when it can work", () => {
  const all = ideasFor({ ai: true, likes: true, next: true });
  assert.equal(all.length, 4);
  const few = ideasFor({ ai: true, likes: false, next: false });
  assert.deepEqual(all.filter((i) => !few.includes(i)), ["Make a playlist from my likes", "Skip to the next song"]);
});

test("without AI every idea is a simple command", () => {
  for (const next of [true, false]) for (const idea of ideasFor({ ai: false, likes: true, next })) assert.ok(parseBasic(idea), idea);
});

test("skipping uses no AI message, and the likes are sent along when an idea is about them", () => {
  const skip = parseBasic("Skip to the next song");
  assert.equal(skip?.type === "control" && skip.command, "next");
  assert.ok(aboutMine("Make a playlist from my likes"));
});
