import { test } from "node:test";
import assert from "node:assert/strict";
import { LIVE, leftToday, personCap, releaseLiveLock, takeLiveLock } from "./server.ts";

test("one voice chat at a time per person, and the lock runs out after the time limit", async () => {
  const who = { key: "lock-test-a", kind: "user" as const };
  const other = { key: "lock-test-b", kind: "user" as const };
  const now = Date.now();
  assert.equal(await takeLiveLock(who, now), true);
  assert.equal(await takeLiveLock(who, now + 1000), false);
  assert.equal(await takeLiveLock(other, now), true); // someone else is not blocked
  // A tab that closed without saying so frees the lock once the token could no longer work.
  assert.equal(await takeLiveLock(who, now + (LIVE.maxSeconds() + 16) * 1000), true);
  await releaseLiveLock(who);
  assert.equal(await takeLiveLock(who, now), true);
  await releaseLiveLock(who);
  await releaseLiveLock(other);
});

test("voice chats per day: 5 for a signed-in person, 2 for a guest", async () => {
  const user = { key: "cap-test-user", kind: "user" as const };
  const guest = { key: "cap-test-guest", kind: "guest" as const };
  assert.equal(await personCap("live", user).remaining(), 5);
  assert.equal(await personCap("live", guest).remaining(), 2);
  assert.equal(await personCap("live", guest).take(), true);
  assert.equal(await personCap("live", guest).take(), true);
  assert.equal(await personCap("live", guest).take(), false);
  assert.equal(await leftToday("live", guest), 0);
  assert.ok((await leftToday("live", user)) <= 5);
});

test("voice is off by default and the defaults hold without env vars", () => {
  const prev = { on: process.env.PUFF_LIVE, model: process.env.PUFF_LIVE_MODEL };
  delete process.env.PUFF_LIVE;
  process.env.PUFF_LIVE_MODEL = "bad model/../x";
  try {
    assert.equal(LIVE.on(), false);
    assert.equal(LIVE.model(), "gemini-live-1");
    assert.equal(LIVE.maxSeconds(), 180);
  } finally {
    if (prev.on === undefined) delete process.env.PUFF_LIVE;
    else process.env.PUFF_LIVE = prev.on;
    if (prev.model === undefined) delete process.env.PUFF_LIVE_MODEL;
    else process.env.PUFF_LIVE_MODEL = prev.model;
  }
});
