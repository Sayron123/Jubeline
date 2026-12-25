import { test } from "node:test";
import assert from "node:assert/strict";
import { DailyCap, RateLimiter, TtlCache, inLocalTime, nextPacificDay, pacificDay } from "./quota.ts";

test("cap stops at the limit and resets at Pacific midnight", () => {
  let now = new Date("2026-12-19T10:00:00Z");
  const cap = new DailyCap(2, () => now);
  assert.equal(cap.take(), true);
  assert.equal(cap.take(), true);
  assert.equal(cap.take(), false);
  assert.equal(cap.remaining, 0);
  now = new Date("2026-12-19T07:59:00Z");
  assert.equal(pacificDay(now), "2026-12-18");
  now = new Date("2026-12-20T08:01:00Z");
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

test("the next day starts at midnight in Los Angeles, also around the clock changes", () => {
  for (const [now, next] of [
    ["2026-12-24T10:00:00Z", "2026-12-25T08:00:00.000Z"], // winter
    ["2026-07-01T06:59:00Z", "2026-07-01T07:00:00.000Z"], // summer, one minute before
    ["2026-07-01T07:00:00Z", "2026-07-02T07:00:00.000Z"],
    ["2026-12-31T20:00:00Z", "2027-01-01T08:00:00.000Z"],
    ["2026-03-08T09:00:00Z", "2026-03-09T07:00:00.000Z"], // the clocks go forward today
    ["2026-11-01T08:00:00Z", "2026-11-02T08:00:00.000Z"], // and back
  ])
    assert.equal(nextPacificDay(new Date(now)).toISOString(), next, now);
});

test("a limit message gets the reader's own clock time, other messages stay", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  const time = new Date("2026-12-25T08:00:00Z").toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  assert.equal(inLocalTime("They come back at midnight Pacific time.", now), `They come back at ${time}.`);
  assert.equal(inLocalTime("Search failed.", now), "Search failed.");
});
