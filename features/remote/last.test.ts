import test from "node:test";
import assert from "node:assert/strict";
import { lastPc, ownerOf } from "./last.ts";
import { codeClaimer } from "./claim.ts";
import { answers } from "./visit.ts";
import { CLAIM_TEXT } from "./words.ts";

function storage() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}
const want = { key: "pc-1", dev: "aaaaaaaa" };

test("the chosen PC is remembered, and the code that led to it only as used", () => {
  const store = storage();
  const last = lastPc(() => store);
  last.choose("me", "them", { code: "ED5480CF" });
  assert.deepEqual(lastPc(() => store).get(), { me: "me", owner: "them", want: null, code: "ED5480CF", used: "ED5480CF", fresh: false, turn: 0 }, "asked about again after a reload");
  last.keep("me", "them", want);
  assert.equal(last.get()?.code, "");
  assert.equal(last.get()?.turn, 1, "noting the PC does not start the remote over");
  assert.deepEqual(lastPc(() => store).get(), { me: "me", owner: "them", want, code: "", used: "ED5480CF", fresh: false, turn: 0 });
  last.choose("me", "me", { want });
  assert.equal(last.get()?.used, "", "a PC from the list needed no code");
  last.clear();
  assert.equal(lastPc(() => store).get(), null);
});

test("broken or missing storage is an empty memory", () => {
  for (const text of ["{", "1", '{"me":1}', '{"me":"a","owner":"b","want":{"key":"pc-1"}}', '{"me":"a","owner":"b","used":"<b>"}']) {
    const store = storage();
    store.setItem("jubeline:remote", text);
    assert.equal(lastPc(() => store).get(), null);
  }
  assert.equal(lastPc(() => { throw new Error("blocked"); }).get(), null);
});

test("the remote opens the PC that was chosen, not just any it may control", () => {
  const last = { me: "me", owner: "me", want, code: "", used: "", fresh: false, turn: 0 };
  const who = { me: "me", guest: false, paired: null };
  assert.equal(ownerOf(last, { ...who, paired: "them" }), "me", "picked from the account, though also paired elsewhere");
  assert.equal(ownerOf(null, { ...who, paired: "them" }), "them");
  assert.equal(ownerOf({ ...last, owner: "them" }, who), "me", "that pairing has ended");
  assert.equal(ownerOf({ ...last, owner: "them", fresh: true }, who), "them", "paired a moment ago");
  assert.equal(ownerOf({ ...last, me: "other", fresh: true }, who), "me", "someone else's choice");
  assert.equal(ownerOf(null, { ...who, guest: true }), null, "a guest phone has no player of its own");
  assert.equal(ownerOf(last, { ...who, me: undefined }), null);
});

/** A phone whose server accepts each of `codes` once, as claim_pair_code() does. */
function claiming(codes: string[]) {
  const asked: string[] = [];
  const store = storage();
  const last = lastPc(() => store);
  let me = "me";
  const pairing = codeClaimer({
    last,
    session: async () => me,
    claim: async (code) => {
      asked.push(code);
      return codes.splice(codes.indexOf(code) >>> 0, 1).length ? { me, owner: "them" } : { error: CLAIM_TEXT.invalid };
    },
  });
  return { ...pairing, last, asked, signIn: (id: string) => (me = id) };
}

test("scanning the same code again opens its PC and burns no try", async () => {
  const p = claiming(["ED5480CF"]);
  assert.equal(await p.use("ED5480CF"), null);
  p.last.keep("me", "them", want);
  const { turn } = p.last.get()!;
  for (let i = 0; i < 6; i++) assert.equal(await p.use("ED5480CF"), null);
  assert.deepEqual(p.asked, ["ED5480CF"], "the server was asked once");
  assert.deepEqual(p.last.get(), { me: "me", owner: "them", want, code: "", used: "ED5480CF", fresh: true, turn: turn + 6 });
});

test("a second scan before the PC answered asks for that PC again", async () => {
  const p = claiming(["ED5480CF"]);
  await p.use("ED5480CF");
  await p.use("ED5480CF");
  assert.equal(p.last.get()?.code, "ED5480CF");
  assert.equal(p.asked.length, 1);
});

test("a code that can't work is sent to the server once", async () => {
  const p = claiming(["ED5480CF", "AAAA1111"]);
  assert.equal(await p.use("BBBB2222"), CLAIM_TEXT.invalid);
  assert.equal(await p.use("BBBB2222"), CLAIM_TEXT.invalid);
  assert.deepEqual(p.asked, ["BBBB2222"]);

  await p.use("ED5480CF");
  p.drop(); // the PC removed its phones
  assert.equal(p.last.get(), null);
  assert.equal(await p.use("ED5480CF"), CLAIM_TEXT.invalid, "the old code can't bring the pairing back");
  assert.equal(p.asked.length, 2);
  assert.equal(await p.use("AAAA1111"), null, "a new one can");
});

test("another account on this phone can't use the last one's code", async () => {
  const p = claiming(["ED5480CF"]);
  await p.use("ED5480CF");
  p.signIn("other");
  assert.equal(await p.use("ED5480CF"), CLAIM_TEXT.invalid);
  assert.equal(p.asked.length, 2);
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
