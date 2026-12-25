import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBack } from "./back.ts";
import { makeJump, placeOf, PLACES, type Host, type Place } from "./jump.ts";

/** A page whose tasks run when `settle` is called. */
function page(where: ReturnType<Host["where"]>) {
  const tasks: (() => void)[] = [];
  const opened: Place[] = [];
  const world = { where, left: 0 };
  const jump = makeJump({
    where: () => world.where,
    open: (to) => void opened.push(to),
    leave: () => void world.left++,
    after: (run) => void tasks.push(run),
  });
  const settle = () => {
    while (tasks.length) tasks.shift()!();
  };
  return { world, opened, jump, settle };
}

test("the four places are accepted, and nothing else", () => {
  for (const to of PLACES) assert.equal(placeOf({ to }), to);
  const refused = ["", "Search", "search ", "account", "settings", "toString", "__proto__", "/login", "https://example.org", "javascript:alert(1)"];
  for (const to of [...refused, 0, null, undefined, ["search"], { to: "search" }]) assert.equal(placeOf({ to }), null, String(to));
  for (const raw of [null, undefined, "search", 1, []]) assert.equal(placeOf(raw), null);
});

test("a shortcut opens its place once", () => {
  const { opened, jump, settle } = page("here");
  jump.ask({ to: "likes" });
  settle();
  jump.look();
  settle();
  assert.deepEqual(opened, ["likes"]);
});

test("a refused name opens nothing, and does not take the place of one that waits", () => {
  const { world, opened, jump, settle } = page("wait");
  jump.ask({ to: "https://example.org" });
  world.where = "here";
  jump.look();
  settle();
  assert.deepEqual(opened, []);

  world.where = "wait";
  jump.ask({ to: "queue" });
  jump.ask({ to: "account" });
  world.where = "here";
  jump.look();
  settle();
  assert.deepEqual(opened, ["queue"]);
});

test("a request that comes before the page is ready waits for it, and the last one counts", () => {
  const { world, opened, jump, settle } = page("wait");
  jump.ask({ to: "search" });
  jump.ask({ to: "puff" });
  settle();
  assert.deepEqual(opened, []);
  world.where = "here";
  jump.look();
  settle();
  assert.deepEqual(opened, ["puff"]);
});

test("another screen is left for the player, which then opens the place", () => {
  const { world, opened, jump, settle } = page("away");
  jump.ask({ to: "search" });
  settle();
  assert.equal(world.left, 1);
  assert.deepEqual(opened, []);
  world.where = "here";
  jump.look();
  settle();
  assert.deepEqual(opened, ["search"]);
  assert.equal(world.left, 1);
});

test("after a cold start Back goes from the place to Home before it leaves the app", () => {
  const entries: (number | null)[] = [null];
  const tasks: (() => void)[] = [];
  const micro: (() => void)[] = [];
  const back = makeBack({
    read: () => entries[entries.length - 1],
    push: (count) => void entries.push(count),
    stamp: (count) => void (entries[entries.length - 1] = count),
    go: () => {},
    later: (run) => void micro.push(run),
    after: (run) => void tasks.push(run),
  });
  let where: ReturnType<Host["where"]> = "wait";
  const jump = makeJump({ where: () => where, open: (to) => back.visit(to), leave: () => {}, after: (run) => void tasks.push(run) });

  // The request is there before the player, whose Back starts to count in a task of its own.
  jump.ask({ to: "search" });
  back.attach(() => {});
  where = "here";
  jump.look();
  while (tasks.length || micro.length) (micro.shift() ?? tasks.shift())!();
  assert.deepEqual(entries, [0, 1]);
});
