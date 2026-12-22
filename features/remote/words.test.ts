import { test } from "node:test";
import assert from "node:assert/strict";
import { problemOf } from "../../shared/lib/problem.ts";
import { canRetry, SYNC_PURPOSE, SYNC_TEXT } from "../plist/words.ts";
import { CLAIM_TEXT, hostStatus, NO_GUESTS, PAIR_TEXT, phoneStatus, SIGN_IN_FIRST } from "./words.ts";

const on = { link: "on", peers: 1, met: true } as const;

test("each sync failure gets its own message", () => {
  const said = (code: string, status: number) => SYNC_TEXT[problemOf({ code, status })];
  assert.match(said("42501", 403), /isn't available for your account/);
  assert.match(said("42501", 401), /signed out/);
  assert.match(said("57014", 500), /too long/);
  assert.match(said("", 0), /Can't connect/);
  assert.match(said("23514", 400), /didn't work this time/);
  assert.equal(new Set(Object.values(SYNC_TEXT)).size, Object.keys(SYNC_TEXT).length);
});

test("trying again is offered only when it can help", () => {
  assert.deepEqual((["off", "syncing", "synced", "expired", "offline", "refused", "slow"] as const).map(canRetry), [false, false, false, false, true, true, true]);
});

test("the phone says what is true", () => {
  assert.deepEqual(phoneStatus(on, true, true), { ok: true, label: "Connected" });
  assert.equal(phoneStatus(on, true, false).label, "No internet");
  assert.equal(phoneStatus({ ...on, peers: 0 }, false, true).label, "PC not found");
  assert.equal(phoneStatus({ ...on, peers: 0, met: false }, false, true).label, "Connecting…", "no guess before we know who is there");
  assert.match(phoneStatus({ ...on, link: "refused" }, false, true).help!, /isn't allowed/);
  assert.match(phoneStatus({ ...on, link: "error" }, false, true).help!, /Trying again/);
});

test("the PC counts connected phones", () => {
  assert.equal(hostStatus("on", 0), "No phone connected right now.");
  assert.equal(hostStatus("on", 1), "1 phone connected.");
  assert.equal(hostStatus("on", 2), "2 phones connected.");
});

test("no message uses developer words", () => {
  const seen = (["off", "connecting", "on", "error", "refused"] as const).flatMap((link) => {
    const { label, help = "" } = phoneStatus({ ...on, link, peers: 0 }, false, true);
    return [label, help, hostStatus(link, 0)];
  });
  const all = [...Object.values(SYNC_TEXT), SYNC_PURPOSE, ...Object.values(PAIR_TEXT), ...Object.values(CLAIM_TEXT), NO_GUESTS, SIGN_IN_FIRST, ...seen];
  for (const text of all) assert.doesNotMatch(text, /supabase|realtime|anonymous|database|server|token|session|NEXT_PUBLIC|vercel/i, text);
});
