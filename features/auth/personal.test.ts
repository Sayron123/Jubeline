import test from "node:test";
import assert from "node:assert/strict";
import { personal } from "./personal.ts";

test("personal keys are scoped to a single HTTPS request and provider", () => {
  const headers = { "x-gemini-key": "test-placeholder" };
  const req = new Request("https://example.com", { headers });
  assert.equal(personal(req, "gemini"), headers["x-gemini-key"]);
  assert.equal(personal(new Request("https://example.com", { headers: { "x-youtube-key": "test-placeholder" } }), "gemini"), null);
  assert.equal(personal(new Request("http://localhost", { headers }), "gemini"), false);
  assert.equal(
    personal(new Request("http://server", { headers: { ...headers, "x-forwarded-proto": "https" } }), "gemini"),
    headers["x-gemini-key"],
  );
  assert.equal(personal(new Request("https://example.com", { headers: { "x-gemini-key": "!" } }), "gemini"), false);
});

test("a Gemini key with a dot is accepted, and one with a space or slash is not", () => {
  const ask = (key: string) => personal(new Request("https://example.com", { headers: { "x-gemini-key": key } }), "gemini");
  assert.equal(ask("AQ.example_key-123"), "AQ.example_key-123");
  assert.equal(ask("AQ.example key-123"), false);
  assert.equal(ask("AQ.example/key-123"), false);
  assert.equal(ask("AQ.example_key-123é"), false);
});
