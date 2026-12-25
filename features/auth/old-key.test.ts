import { test } from "node:test";
import assert from "node:assert/strict";
import { dropYouTubeKey } from "./old-key.ts";

function storage(first: Record<string, string>) {
  const map = new Map(Object.entries(first));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test("a saved YouTube key is deleted from the browser, and the AI keys stay", async () => {
  const store = storage({ "jubeline:key:youtube": "old-placeholder", "jubeline:key:gemini": "g", "jubeline:key:ai": "a" });
  await dropYouTubeKey(store, null);
  assert.deepEqual([...store.map.keys()], ["jubeline:key:gemini", "jubeline:key:ai"]);
});

test("the desktop's secure store is cleared until that worked, then never asked again", async () => {
  const store = storage({});
  let asked = 0;
  const secure = (works: boolean) => async () => {
    asked++;
    if (!works) throw new Error("Key store unavailable");
  };
  await dropYouTubeKey(store, secure(false));
  await dropYouTubeKey(store, secure(true));
  await dropYouTubeKey(store, secure(true));
  assert.equal(asked, 2);
});

test("blocked storage does not break the start", async () => {
  const no = () => {
    throw new Error("blocked");
  };
  await dropYouTubeKey({ getItem: no, setItem: no, removeItem: no }, null);
});
