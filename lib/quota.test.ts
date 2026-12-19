import { test } from "node:test";
import assert from "node:assert/strict";
import { DailyCap, RateLimiter, TtlCache, pacificDay } from "./quota.ts";

test("cap stops at the limit and resets at Pacific midnight", () => {
  let now = new Date("2026-12-19T10:00:00Z");
  const cap = new DailyCap(2, () => now);
  assert.equal(cap.take(), true);
  assert.equal(cap.take(), true);
  assert.equal(cap.take(), false);
  assert.equal(cap.remaining, 0);
  now = new Date("2026-12-19T07:59:00Z"); // 23:59 PST on Dec 18
  assert.equal(pacificDay(now), "2026-12-18");
  now = new Date("2026-12-20T08:01:00Z"); // 00:01 PST Dec 20
  assert.equal(cap.take(), true);
});

test("lock blocks until the next day", () => {
  let now = new Date("2026-12-19T10:00:00Z");
  const cap = new DailyCap(90, () => now);
  cap.lock();
  assert.equal(cap.take(), false);
  now = new Date("2026-12-20T10:00:00Z");
  assert.equal(cap.take(), true);
});

test("cache expires and evicts oldest", () => {
  let t = 0;
  const c = new TtlCache<number>(100, 2, () => t);
  c.set("a", 1);
  c.set("b", 2);
  c.set("c", 3);
  assert.equal(c.get("a"), undefined);
  assert.equal(c.get("b"), 2);
  t = 101;
  assert.equal(c.get("b"), undefined);
});

test("rate limiter allows max hits per window, per key", () => {
  let t = 0;
  const r = new RateLimiter(2, 1000, () => t);
  assert.equal(r.take("a"), true);
  assert.equal(r.take("a"), true);
  assert.equal(r.take("a"), false);
  assert.equal(r.take("b"), true);
  t = 1001;
  assert.equal(r.take("a"), true);
});
