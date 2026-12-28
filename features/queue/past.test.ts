import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { addPast, adoptPast, clearPast, dropPast, MOST, rawPast, readPast } from "./past.ts";

let mem: Map<string, string>;
beforeEach(() => {
  mem = new Map();
  const value = {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, val: string) => void mem.set(key, val),
    removeItem: (key: string) => void mem.delete(key),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value });
});
const list = (id?: string) => readPast(rawPast(id));

test("the newest search is first, and the same words are saved once", () => {
  addPast("Beyoncé");
  addPast("lany");
  addPast("  beyonce  ");
  addPast("cup   of joe");
  assert.deepEqual(list(), ["cup of joe", "beyonce", "lany"]);
});

test("the list has a limit, and empty or too long text is left out", () => {
  for (let i = 0; i < MOST + 5; i++) addPast("song " + i);
  addPast(" ");
  addPast("x".repeat(101));
  assert.equal(list().length, MOST);
  assert.equal(list()[0], "song " + (MOST + 4));
});

test("one search or all of them can be removed, and nothing stays in storage", () => {
  addPast("a");
  addPast("b");
  dropPast("A");
  assert.deepEqual(list(), ["b"]);
  clearPast();
  assert.equal(mem.size, 0);
});

test("accounts and guests are apart", () => {
  addPast("mine", "me");
  addPast("guest");
  assert.deepEqual([list("me"), list(), list("other")], [["mine"], ["guest"], []]);
});

test("a guest's searches go to the account once, and never over its own", () => {
  addPast("guest");
  adoptPast("me");
  assert.deepEqual([list("me"), list()], [["guest"], []]);
  addPast("second guest");
  adoptPast("me");
  assert.deepEqual([list("me"), list()], [["guest"], ["second guest"]]);
});

test("broken or strange saved text is an empty list or loses only the strange parts", () => {
  for (const raw of [null, "", "{", "{}", "5"]) assert.deepEqual(readPast(raw), []);
  assert.deepEqual(readPast(JSON.stringify(["a", 5, null, " ", "x".repeat(101), "b"])), ["a", "b"]);
});

test("a browser that blocks storage breaks nothing", () => {
  const no = () => {
    throw new Error("blocked");
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: no, setItem: no, removeItem: no } });
  addPast("a");
  adoptPast("me");
  assert.deepEqual(list(), []);
});
