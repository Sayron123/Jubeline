import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { at, blend, fit, lookAt, type Box } from "./frames.ts";

const read = (path: string) => JSON.parse(readFileSync("public/mascots/" + path, "utf8"));
const sheet = read("puff/puff.json");
const rows = Object.entries(sheet.animations) as [string, { row: number; durationsMs: number[] }][];
const total = (ms: number[]) => ms.reduce((a, b) => a + b, 0);

test("a drawing stays up for exactly its own time, and the loop wraps", () => {
  const ms = [100, 50, 200];
  assert.deepEqual(at(ms, 0), { i: 0, t: 0, done: 0 });
  assert.equal(at(ms, 99.9).i, 0);
  assert.equal(at(ms, 100).i, 1);
  assert.equal(at(ms, 150).i, 2);
  assert.deepEqual(at(ms, 350 + 120), { i: 1, t: 20, done: 120 / 350 });
});

test("the shape moves on every refresh of a 200 Hz screen, in every animation", () => {
  for (const [name, { durationsMs: ms }] of rows)
    for (let now = 0; now < total(ms); now += 5) {
      const step = (blend(ms, now + 5, 4).pos - blend(ms, now, 4).pos + ms.length) % ms.length;
      assert.ok(step > 0 && step < 0.1, `${name} at ${now} ms moved ${step}`);
    }
});

test("no cell jumps in or out: its share changes a little at a time, also where the loop wraps", () => {
  const share = (ms: number[], now: number) => {
    const { a, b, mix } = blend(ms, now, 4);
    return new Map([
      [a, 1 - mix],
      [b, mix],
    ]);
  };
  for (const [name, { durationsMs: ms }] of rows)
    for (let now = 0; now < total(ms); now++) {
      const was = share(ms, now);
      const is = share(ms, now + 1);
      for (const cell of [...was.keys(), ...is.keys()]) {
        const change = Math.abs((is.get(cell) ?? 0) - (was.get(cell) ?? 0));
        assert.ok(change < 0.08, `${name}, cell ${cell} at ${now} ms changed by ${change}`);
      }
    }
});

test("two drawings show together for 40 ms at most, so eyes do not look double", () => {
  for (const [name, { durationsMs: ms }] of rows) {
    let both = 0;
    for (let now = 0; now < total(ms); now++) {
      const { a, b, mix } = blend(ms, now, 4);
      if (Math.floor(a / 4) !== Math.floor(b / 4) && mix > 0 && mix < 1) both++;
    }
    assert.ok(both > 0 && both <= 40 * ms.length, `${name}: ${both} ms`);
  }
});

test("a cell is drawn as it is at its own place, and fitted to the outline elsewhere", () => {
  const boxes: Box[] = [
    [10, 40, 90, 100],
    [20, 0, 80, 100],
  ];
  assert.deepEqual(fit(boxes, 0, 0, 100, 100), [0, 0, 100, 100]);
  const [x, y, w, h] = fit(boxes, 0, 1, 100, 100);
  assert.deepEqual([x + 0.1 * w, y + 0.4 * h, x + 0.9 * w, y + h].map(Math.round), boxes[1]);
  assert.deepEqual(fit(boxes, -0.25, -0.25, 100, 100), [0, 0, 100, 100]);
});

test("looks at the pointer in the nearest of 16 directions, and only when it is close", () => {
  const deg = (dx: number, dy: number) => lookAt(sheet.look, dx, dy)?.clockwiseDegreesFromUp;
  assert.equal(deg(0, -100), 0);
  assert.equal(deg(100, 0), 90);
  assert.equal(deg(0, 100), 180);
  assert.equal(deg(-100, 0), 270);
  assert.equal(deg(-10, -100), 0);
  assert.equal(deg(400, 400), undefined);
});

test("every character's smooth.json matches the layout in puff.json", () => {
  const names = readdirSync("public/mascots").filter((dir) => existsSync(`public/mascots/${dir}/sheet.webp`));
  assert.ok(names.length >= 3);
  for (const name of names) {
    const { steps, rows: list, boxes, bareBoxes } = read(name + "/smooth.json");
    assert.equal(steps, 4);
    for (const [id, { row, durationsMs }] of rows)
      for (const set of [boxes, bareBoxes])
        assert.equal(set[list.indexOf(row)]?.length, durationsMs.length, `${name}: ${id}`);
  }
});
