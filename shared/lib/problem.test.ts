import { test } from "node:test";
import assert from "node:assert/strict";
import { check, logProblem, problemOf } from "./problem.ts";

const thrown = (status: number, code: string, message = "") => {
  try {
    check({ error: { message, code }, status });
  } catch (err) {
    return err;
  }
  throw new Error("check did not throw");
};

test("a missing grant or table is refused, not offline", () => {
  assert.equal(problemOf(thrown(403, "42501", "permission denied for table playlists")), "refused");
  assert.equal(problemOf(thrown(404, "PGRST205")), "refused");
  assert.equal(problemOf(thrown(404, "42P01")), "refused");
  assert.equal(problemOf(thrown(404, "PGRST202")), "refused");
});

test("the same refusal without a session means it expired", () => {
  assert.equal(problemOf(thrown(401, "42501", "permission denied for table playlists")), "expired");
  assert.equal(problemOf(thrown(401, "PGRST303", "JWT expired")), "expired");
  assert.equal(problemOf(Object.assign(new Error("Auth session missing!"), { name: "AuthSessionMissingError", status: 400 })), "expired");
});

test("no answer at all is offline", () => {
  assert.equal(problemOf(thrown(0, "", "TypeError: Failed to fetch")), "offline");
  assert.equal(problemOf(new TypeError("Load failed")), "offline");
  assert.equal(problemOf(Object.assign(new Error("{}"), { name: "AuthRetryableFetchError", status: 0 })), "offline");
  assert.equal(problemOf(thrown(403, "42501"), false), "offline", "the browser says there is no network");
});

test("timeouts, limits and everything else", () => {
  assert.equal(problemOf(new DOMException("too slow", "TimeoutError")), "slow");
  assert.equal(problemOf(thrown(500, "57014", "canceling statement due to statement timeout")), "slow");
  assert.equal(problemOf(Object.assign(new Error("x"), { code: "over_request_rate_limit", status: 429 })), "busy");
  assert.equal(problemOf(thrown(400, "23514", "violates check constraint")), "failed");
  assert.equal(problemOf(thrown(413, "54000", "library is full")), "full");
  assert.equal(problemOf(undefined), "failed");
});

test("a good answer passes", () => {
  check({ error: null, status: 200 });
});

test("the log never quotes a message that may hold saved values", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  logProblem("sync", thrown(400, "22P02", 'invalid input syntax for type uuid: "my secret playlist"'));
  logProblem("sync", thrown(403, "42501", "permission denied for table playlists"));
  const [first, second] = warn.mock.calls.map((c) => JSON.stringify(c.arguments));
  assert.ok(!first.includes("secret") && first.includes("22P02"));
  assert.ok(second.includes("permission denied for table playlists"));
});
