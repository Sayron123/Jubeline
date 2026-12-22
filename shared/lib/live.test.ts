import { test } from "node:test";
import assert from "node:assert/strict";
import { live } from "./live.ts";

const settle = () => new Promise((done) => setImmediate(done));

test("loads once when watched and tells the watchers", async () => {
  let loads = 0;
  let told = 0;
  const store = live(async () => ++loads);
  assert.equal(store.get(), undefined);
  assert.equal(loads, 0, "nothing loads until it is watched");
  const stops = [store.subscribe(() => told++), store.subscribe(() => told++)];
  await settle();
  assert.deepEqual([store.get(), loads, told], [1, 1, 2]);
  await store.refresh();
  assert.equal(store.get(), 2);
  stops.forEach((stop) => stop());
});

test("a slow load never overwrites something newer", async () => {
  const waiting: ((n: number) => void)[] = [];
  const store = live(() => new Promise<number>((done) => waiting.push(done)));
  const stop = store.subscribe(() => {});
  store.set(7);
  waiting[0](1);
  await settle();
  assert.equal(store.get(), 7);

  void store.refresh();
  stop();
  waiting[1](2);
  await settle();
  assert.equal(store.get(), 7, "nobody is watching any more");
});
