import { test } from "node:test";
import assert from "node:assert/strict";
import { GET } from "../../app/api/health/route.ts";
import { keyNote, keyStatus } from "./key-status.ts";

test("the health check says which keys exist and never shows them", async (ctx) => {
  const { YOUTUBE_API_KEY, GEMINI_API_KEY } = process.env;
  ctx.after(() => {
    for (const [name, val] of Object.entries({ YOUTUBE_API_KEY, GEMINI_API_KEY })) {
      if (val === undefined) delete process.env[name];
      else process.env[name] = val;
    }
  });
  process.env.YOUTUBE_API_KEY = "test-secret-value";
  process.env.GEMINI_API_KEY = "";
  assert.equal(await GET().text(), '{"ok":true,"keys":{"youtube":true,"gemini":false}}');
});

test("the status names the key that requests use", () => {
  assert.equal(keyStatus(false, true), "Built-in key in use");
  assert.equal(keyStatus(true, true), "Your key in use");
  assert.equal(keyStatus(true, null), "Your key in use");
  assert.equal(keyStatus(false, false), "No key yet");
  assert.equal(keyStatus(false, null), "Couldn’t check");
  assert.equal(keyStatus(null, true), "Couldn’t check");
  assert.equal(keyStatus(undefined, true), "Checking…");
  assert.equal(keyStatus(false, undefined), "Checking…");
});

test("a built-in key is promised only when the server has one", () => {
  assert.match(keyNote({ youtube: true, gemini: true }), /don’t need/);
  for (const built of [null, undefined, { youtube: false, gemini: false }, { youtube: true, gemini: false }])
    assert.doesNotMatch(keyNote(built), /don’t need/);
  assert.match(keyNote({ youtube: true, gemini: false }), /YouTube only.*Gemini key below/);
});
