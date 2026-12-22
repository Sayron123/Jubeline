import test from "node:test";
import assert from "node:assert/strict";
import { makeLoader } from "./loader.ts";

const ok = () => Promise.resolve(Response.json({ guides: [{ title: "Start", href: "/docs", body: "x" }] }));

test("a failed load makes one request until it is asked for again", async () => {
  let calls = 0;
  const l = makeLoader(() => {
    calls++;
    return Promise.reject(new Error("offline"));
  });
  assert.equal(await l.load(), null);
  for (let i = 0; i < 20; i++) await l.load(); // what a component does on every render
  assert.equal(calls, 1);
  l.retry();
  assert.equal(await l.load(), null);
  assert.equal(calls, 2);
});

test("a late failure is not retried while the pop-up is still waiting", async () => {
  let calls = 0;
  const l = makeLoader(async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 20));
    return new Response("no", { status: 500 });
  });
  const first = l.load();
  l.retry(); // nothing has failed yet, so this must not start a second request
  l.load();
  assert.equal(await first, null);
  assert.equal(calls, 1);
});

test("a successful load is kept and retry leaves it alone", async () => {
  let calls = 0;
  const l = makeLoader(() => (calls++, ok()));
  assert.equal((await l.load())?.length, 1);
  l.retry();
  await l.load();
  assert.equal(calls, 1);
});

test("an empty or broken answer counts as a failure", async () => {
  const l = makeLoader(() => Promise.resolve(Response.json({ guides: [] })));
  assert.equal(await l.load(), null);
});
