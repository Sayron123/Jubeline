import { test } from "node:test";
import assert from "node:assert/strict";
import { chosenLabel, enough, makeChosen, pickedLine } from "./chosen.ts";
import { KEY } from "./find.ts";

function memory(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

test("a press adds a kind, another takes it away, and the choice is saved", () => {
  const store = memory({ [KEY]: '["opm"]' });
  const chosen = makeChosen(() => store);
  let told = 0;
  const stop = chosen.subscribe(() => told++);
  chosen.toggle("games");
  chosen.toggle("rock");
  assert.deepEqual([chosen.get(), told], [["opm", "games", "rock"], 2]);
  chosen.toggle("opm");
  stop();
  assert.equal(store.getItem(KEY), '["games","rock"]');
  assert.deepEqual(makeChosen(() => store).get(), ["rock", "games"]);
});

test("the same list comes back until something changes, or React would draw without end", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const chosen = makeChosen(blocked);
  assert.equal(chosen.get(), chosen.get());
  chosen.toggle("opm");
  assert.deepEqual(chosen.get(), ["opm"]);
});

test("the button asks, then names two kinds in the list's order and counts the rest", () => {
  assert.equal(chosenLabel([]), "What do you like?");
  assert.equal(chosenLabel(["games"]), "Games");
  assert.equal(chosenLabel(["games", "opm"]), "OPM, Games");
  assert.equal(chosenLabel(["food", "games", "opm", "rock"]), "OPM, Rock +2");
});

test("three kinds are enough", () => {
  const some = (n: number) => ["opm", "pop", "games", "news"].slice(0, n);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => enough(some(n))), [false, false, false, true, true]);
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((n) => pickedLine(some(n))),
    ["Pick at least 3", "1 of 3 picked", "2 of 3 picked", "3 picked", "4 picked"],
  );
});
