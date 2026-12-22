import { test } from "node:test";
import assert from "node:assert/strict";
import { validKey } from "./key-format.ts";

test("keys with letters, numbers, underscores, hyphens and dots are accepted", () => {
  for (const key of ["AQ.example_key-123", "abcdefghij", "a-b_c-d_e1", "x".repeat(256), "AIza" + "0".repeat(35)])
    assert.equal(validKey(key), true, key);
});

test("keys of the wrong length are refused", () => {
  assert.equal(validKey("a".repeat(9)), false);
  assert.equal(validKey("a".repeat(257)), false);
  assert.equal(validKey(""), false);
});

test("anything that could break a header or a URL is refused", () => {
  const bad = [
    "AQ.example key-123", // space
    "AQ.example_key-123\n", // trailing line break
    "AQ.example\r\nx-evil: 1", // header injection
    "AQ.example/key-123", // slash
    "AQ.example?key=123", // query
    "AQ.example_key-123é", // not ASCII
    "ＡＱ.example_key-123", // full-width letters
    "AQ.example_key-123\t",
    "AQ.example_key-123\0",
  ];
  for (const key of bad) assert.equal(validKey(key), false, JSON.stringify(key));
});
