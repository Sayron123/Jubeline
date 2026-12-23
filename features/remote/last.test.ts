import test from "node:test";
import assert from "node:assert/strict";
import { lastPc, ownerOf } from "./last.ts";
import { answers } from "./visit.ts";

function storage() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}
const want = { key: "pc-1", dev: "aaaaaaaa" };

test("the chosen PC is remembered, a code is not", () => {
  const store = storage();
  const last = lastPc(() => store);
  last.choose("me", "them", { code: "ED5480CF" });
  assert.equal(store.data.size, 0);
  last.keep("me", "them", want);
  assert.equal(last.get()?.code, "");
  assert.equal(last.get()?.turn, 1, "noting the PC does not start the remote over");
  assert.deepEqual(lastPc(() => store).get(), { me: "me", owner: "them", want, code: "", fresh: false, turn: 0 });
  last.clear();
  assert.equal(lastPc(() => store).get(), null);
});

test("broken or missing storage is an empty memory", () => {
  for (const text of ["{", "1", '{"me":1}', '{"me":"a","owner":"b","want":{"key":"pc-1"}}']) {
    const store = storage();
    store.setItem("jubeline:remote", text);
    assert.equal(lastPc(() => store).get(), null);
  }
  assert.equal(lastPc(() => { throw new Error("blocked"); }).get(), null);
});

test("the remote opens the PC that was chosen, not just any it may control", () => {
  const last = { me: "me", owner: "me", want, code: "", fresh: false, turn: 0 };
  const who = { me: "me", guest: false, paired: null };
  assert.equal(ownerOf(last, { ...who, paired: "them" }), "me", "picked from the account, though also paired elsewhere");
  assert.equal(ownerOf(null, { ...who, paired: "them" }), "them");
  assert.equal(ownerOf({ ...last, owner: "them" }, who), "me", "that pairing has ended");
  assert.equal(ownerOf({ ...last, owner: "them", fresh: true }, who), "them", "paired a moment ago");
  assert.equal(ownerOf({ ...last, me: "other", fresh: true }, who), "me", "someone else's choice");
  assert.equal(ownerOf(null, { ...who, guest: true }), null, "a guest phone has no player of its own");
  assert.equal(ownerOf(last, { ...who, me: undefined }), null);
});

test("Not now counts for the visit, also after a reload", () => {
  const store = storage();
  const visit = answers(() => store);
  visit.answer([{ dev: "aaaaaaaa" }]);
  visit.answer([{ dev: "aaaaaaaa" }, { dev: "bbbbbbbb" }]);
  assert.deepEqual(visit.get(), ["aaaaaaaa", "bbbbbbbb"]);
  assert.deepEqual(answers(() => store).get(), ["aaaaaaaa", "bbbbbbbb"]);
  assert.deepEqual(answers(storage).get(), [], "a new start asks again");
  store.setItem("jubeline:asked-pcs", "{}");
  assert.deepEqual(answers(() => store).get(), []);
});
