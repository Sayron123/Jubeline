import test from "node:test";
import assert from "node:assert/strict";
import { rowStore } from "./rows.ts";

/** A decoder whose pictures arrive when the test says so. */
function fake() {
  const asked: number[] = [];
  const open = new Set<number>();
  const waiting = new Map<number, { done: (img: { row: number; close(): void }) => void; fail: (err: Error) => void }>();
  return {
    asked,
    open,
    decode: (row: number) => {
      asked.push(row);
      return new Promise<{ row: number; close(): void }>((done, fail) => waiting.set(row, { done, fail }));
    },
    arrive: async (row: number) => {
      open.add(row);
      waiting.get(row)!.done({ row, close: () => open.delete(row) });
      await new Promise(setImmediate);
    },
    fail: async (row: number) => {
      waiting.get(row)!.fail(new Error("no"));
      await new Promise(setImmediate);
    },
  };
}

test("only the rows that are asked for are decoded, each once", async () => {
  const f = fake();
  const rows = rowStore(f.decode, false);
  assert.deepEqual(f.asked, []);
  assert.equal(rows.get(4), null);
  assert.equal(rows.get(4), null);
  await f.arrive(4);
  assert.equal(rows.get(4)?.row, 4);
  rows.get(0);
  await f.arrive(0);
  rows.get(4);
  assert.deepEqual(f.asked, [4, 0]);
  assert.deepEqual([...f.open], [4, 0]);
});

test("a thrifty store never holds more than two rows, and keeps the one on screen until the next is there", async () => {
  const f = fake();
  const rows = rowStore(f.decode, true);
  rows.get(0);
  await f.arrive(0);
  rows.get(0);
  for (const row of [4, 6, 3, 5]) {
    const before = [...f.open];
    assert.equal(before.length, 1);
    assert.equal(rows.get(row), null);
    assert.deepEqual([...f.open], before); // still on screen
    await f.arrive(row);
    assert.equal(f.open.size, 2);
    assert.equal(rows.get(row)?.row, row);
    assert.deepEqual([...f.open], [row]);
  }
});

test("a thrifty store decodes one row at a time, and drops one that nobody wants any more", async () => {
  const f = fake();
  const rows = rowStore(f.decode, true);
  rows.get(0);
  await f.arrive(0);
  rows.get(0);
  rows.get(4);
  rows.get(6);
  assert.deepEqual(f.asked, [0, 4]);
  await f.arrive(4);
  assert.deepEqual([...f.open], [0]);
  rows.get(6);
  await f.arrive(6);
  assert.equal(rows.get(6)?.row, 6);
});

test("a thrifty store frees a row that arrived but was never shown", async () => {
  const f = fake();
  const rows = rowStore(f.decode, true);
  rows.get(0);
  await f.arrive(0);
  rows.get(0);
  for (const row of [4, 6, 3, 5]) {
    rows.get(row);
    await f.arrive(row);
    assert.deepEqual([...f.open], [0, row]);
  }
});

test("a row that can't be decoded is tried again only after another one, and does not block the others", async () => {
  const f = fake();
  const rows = rowStore(f.decode, true);
  rows.get(2);
  await f.fail(2);
  assert.equal(rows.get(2), undefined);
  assert.deepEqual(f.asked, [2]);
  rows.get(1);
  await f.arrive(1);
  assert.equal(rows.get(1)?.row, 1);
  assert.equal(rows.get(2), null);
  await f.arrive(2);
  assert.equal(rows.get(2)?.row, 2);
});

test("closing frees every row, also one that arrives later", async () => {
  const f = fake();
  const rows = rowStore(f.decode, false);
  rows.get(0);
  await f.arrive(0);
  rows.get(1);
  rows.close();
  await f.arrive(1);
  assert.equal(f.open.size, 0);
});
