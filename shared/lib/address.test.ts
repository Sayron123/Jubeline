import assert from "node:assert/strict";
import { test } from "node:test";
import { replaceAddress } from "./address.ts";

test("cleaning the address keeps what is on the history entry, and Next.js takes the new address", async () => {
  const next = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: "tree" };
  let state: Record<string, unknown> = { ...next, jubeline: 2 };
  let router = "/player?error=denied";
  let patched = false;
  const history = {
    get state() {
      return state;
    },
    replaceState(data: Record<string, unknown>, _: string, url: string) {
      // Next.js, once its effect ran: a state with its mark is its own, and any other gets its data added.
      assert.ok(patched, "called before Next.js patched it");
      if (data.__NA) state = data;
      else {
        state = { ...data, ...next };
        router = url;
      }
    },
  };
  Object.assign(globalThis, { window: { history } });

  replaceAddress("/player");
  patched = true; // React runs every mount effect before the microtask
  await Promise.resolve();

  assert.deepEqual(state, { ...next, jubeline: 2 });
  assert.equal(router, "/player");
});
