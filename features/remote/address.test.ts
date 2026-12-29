import test from "node:test";
import assert from "node:assert/strict";
import { installAddress } from "./address.ts";

const KEY = "jubeline:device";
function store(start?: string) {
  const data = new Map(start ? [[KEY, start]] : []);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

test("stays the same until it is renewed, also after a restart", () => {
  const s = store();
  const one = installAddress(() => s);
  const first = one.get();
  assert.match(first, /^[a-f0-9]{16}$/);
  assert.equal(one.get(), first);
  assert.equal(installAddress(() => s).get(), first);
  let told = 0;
  const stop = one.subscribe(() => told++);
  one.renew();
  assert.notEqual(one.get(), first);
  assert.equal(told, 1);
  assert.equal(installAddress(() => s).get(), one.get());
  stop();
});

test("a broken saved one is replaced, and without storage it lasts for the visit", () => {
  assert.match(installAddress(() => store("<b>")).get(), /^[a-f0-9]{16}$/);
  const none = installAddress(() => {
    throw new Error("blocked");
  });
  const first = none.get();
  assert.equal(none.get(), first);
  none.renew();
  assert.notEqual(none.get(), first);
});

test("another tab's new address counts here too", () => {
  const s = store();
  const tab = new EventTarget();
  const real = { add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  Object.assign(globalThis, { addEventListener: tab.addEventListener.bind(tab), removeEventListener: tab.removeEventListener.bind(tab) });
  try {
    const here = installAddress(() => s);
    const first = here.get();
    let told = 0;
    const stop = here.subscribe(() => told++);
    const next = "0123456789abcdef";
    const hear = (key: string, newValue: string) => tab.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
    hear("other", next);
    assert.equal(here.get(), first);
    s.data.set(KEY, next);
    hear(KEY, next);
    assert.deepEqual([here.get(), told], [next, 1]);
    stop();
  } finally {
    Object.assign(globalThis, { addEventListener: real.add, removeEventListener: real.remove });
  }
});
