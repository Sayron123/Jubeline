import { test } from "node:test";
import assert from "node:assert/strict";
import { problemOf } from "../../shared/lib/problem.ts";
import { canRetry, SYNC_PURPOSE, SYNC_TEXT } from "../plist/words.ts";
import { askText, CLAIM_TEXT, CODE_USED, hostStatus, PHONE_CONNECTED, PAIRING_ENDED, MUSIC_STOPS, NO_CAMERA, NO_GUESTS, NO_SITE_CAMERA, NOT_A_CODE, PAIR_TEXT, phoneStatus, SCAN_FAILED, SIGN_IN_FIRST } from "./words.ts";

const on = { link: "on", met: true } as const;
const CHOICES = ["player", "none", "gone", "pick", "ask", "code", "old"] as const;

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
  assert.deepEqual(phoneStatus(on, "player", true, true), { ok: true, label: "Connected" });
  assert.equal(phoneStatus(on, "player", false, true).label, "Connecting…");
  assert.equal(phoneStatus(on, "player", true, false).label, "No internet");
  assert.equal(phoneStatus(on, "none", false, true).label, "PC not found");
  assert.equal(phoneStatus({ ...on, met: false }, "none", false, true).label, "Connecting…", "no guess before we know who is there");
  assert.match(phoneStatus({ ...on, link: "refused" }, "none", false, true).help!, /Trying again/, "an ended pairing gets its own screen");
  assert.equal(phoneStatus({ ...on, link: "off" }, "none", false, true).needsManualRetry, true, "nothing else reconnects it");
  assert.match(phoneStatus({ ...on, link: "error" }, "none", false, true).help!, /Trying again/);
  for (const is of CHOICES) assert.equal(phoneStatus(on, is, true, true).ok, is === "player", is);
  assert.match(phoneStatus(on, "old", true, true).help!, /Update Jubeline/);
});

test("the PC counts connected phones", () => {
  assert.equal(hostStatus("on", 0), "No phone connected right now.");
  assert.equal(hostStatus("on", 1), "1 phone connected.");
  assert.equal(hostStatus("on", 2), "2 phones connected.");
  assert.match(hostStatus("on", 0, true), /older Jubeline/);
});

test("no message uses developer words", () => {
  const seen = (["off", "connecting", "on", "error", "refused"] as const).flatMap((link) => {
    const { label, help = "" } = phoneStatus({ ...on, link }, "none", false, true);
    return [label, help, hostStatus(link, 0)];
  });
  const choices = CHOICES.flatMap((is) => [phoneStatus(on, is, false, true).label, phoneStatus(on, is, false, true).help ?? ""]);
  const mine = [...choices, hostStatus("on", 0, true), NOT_A_CODE, NO_CAMERA, NO_SITE_CAMERA, SCAN_FAILED, MUSIC_STOPS, askText(1), askText(2), PHONE_CONNECTED, CODE_USED, PAIRING_ENDED];
  const all = [...mine, ...Object.values(SYNC_TEXT), SYNC_PURPOSE, ...Object.values(PAIR_TEXT), ...Object.values(CLAIM_TEXT), NO_GUESTS, SIGN_IN_FIRST, ...seen];
  for (const text of all) assert.doesNotMatch(text, /supabase|realtime|anonymous|database|server|token|session|NEXT_PUBLIC|vercel/i, text);
});
