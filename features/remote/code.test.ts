import { test } from "node:test";
import assert from "node:assert/strict";
import { encode } from "uqr";
import { isPairHash, pairLink, parseCode, typedCode } from "./code.ts";

test("only a full code counts", () => {
  assert.equal(parseCode("ED5480CF"), "ED5480CF");
  for (const text of ["", "ED5480", "ED5480C", "ED5480CF1", "ED5480CG", "--------"]) assert.equal(parseCode(text), null, text);
});

test("takes codes as people type and paste them", () => {
  for (const text of ["ed5480cf", " ED54 80CF ", "ED54-80CF", "E D 5 4 8 0 C F", "ED54\u00a080CF\n", "ED548OCF"]) assert.equal(parseCode(text), "ED5480CF", text);
  assert.equal(parseCode("AIL00000"), "A1100000");
});

test("the boxes hold only what a code can have, and never more than eight", () => {
  assert.equal(typedCode("ed54", ""), "ED54");
  assert.equal(typedCode("ED54-", "ED54"), "ED54", "nobody has to type the dash");
  assert.equal(typedCode("ED54 8", "ED54"), "ED548", "nor a space");
  assert.equal(typedCode("EDG", "ED"), "ED", "no code has a G");
  assert.equal(typedCode("oil", ""), "011");
  assert.equal(typedCode("ED5480C", "ED5480CF"), "ED5480C", "backspace");
  assert.equal(typedCode("ED5480CF1", "ED5480CF"), "ED5480CF", "a ninth is ignored");
  assert.equal(typedCode("https://example.test/remote", "ED"), "ED", "a link without a code doesn't fill the boxes");
});

test("reads the code back from the link", () => {
  const link = pairLink("https://example.test/remote", "ED5480CF");
  const url = new URL(link);
  assert.equal(url.pathname + url.search, "/remote", "nothing the server sees holds the code");
  assert.ok(isPairHash(url.hash));
  assert.equal(parseCode(url.hash), "ED5480CF");
  assert.equal(parseCode(link), "ED5480CF", "the whole link can be pasted");
});

test("ignores other fragments and broken links", () => {
  assert.equal(isPairHash(""), false);
  assert.equal(isPairHash("#access_token=abc"), false);
  assert.equal(parseCode("#access_token=ED5480CF"), null);
  assert.equal(parseCode("#pair=ED54"), null);
  assert.equal(parseCode("#pair=<script>"), null);
});

test("the link fits a small QR code", () => {
  assert.ok(encode(pairLink("https://jubeline.vercel.app/remote", "ED5480CF"), { ecc: "M", border: 0 }).size <= 33);
});

test("other QR codes are not taken for a pairing code", () => {
  const other = ["https://example.test/", "https://example.test/ED5480CF", "WIFI:S:home;T:WPA;P:secret12;;", "javascript:alert(1)", "otpauth://totp/x?secret=ED5480CF", "BEGIN:VCARD"];
  for (const text of other) assert.equal(parseCode(text), null, text);
  // Another site's link gives at most a code, which only counts if our own database knows it. The address is never opened.
  assert.equal(parseCode("https://evil.test/remote#pair=ED5480CF"), "ED5480CF");
});
