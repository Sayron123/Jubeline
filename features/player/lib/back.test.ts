import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBack, walk } from "./back.ts";
import type { View } from "./phone.ts";

/** A browser tab's history, with tasks that run when `settle` is called. */
function world() {
  const entries: (number | null)[] = [null];
  let index = 0;
  let tasks: (() => void)[] = [];
  let micro: (() => void)[] = [];
  let left = false;

  const back = makeBack({
    read: () => entries[index],
    push: (count) => void entries.splice(++index, entries.length, count),
    stamp: (count) => void (entries[index] = count),
    go: (by) =>
      void tasks.push(() => {
        index += by;
        back.popped();
      }),
    later: (run) => void micro.push(run),
    after: (run) => void tasks.push(run),
  });

  function microtasks() {
    while (micro.length) micro.shift()!();
  }

  function settle() {
    do {
      microtasks();
      tasks.shift()?.();
    } while (micro.length || tasks.length);
  }

  let view: View = "home";
  const show = (to: View) => {
    view = to;
    back.visit(to);
  };
  let detach = back.attach(show);
  settle();

  return {
    back,
    settle,
    view: () => view,
    /** Steps that Back has before it leaves. */
    steps: () => index,
    left: () => left,
    open(...to: View[]) {
      for (const v of to) {
        show(v);
        settle();
      }
    },
    /** A pop-up, or an open playlist. */
    layer(name: string, closed: string[]) {
      const remove = back.add(() => {
        closed.push(name);
        remove();
      });
      settle();
      return remove;
    },
    press() {
      if (index === 0) left = true;
      else {
        index--;
        back.popped();
      }
      settle();
    },
    forward() {
      index++;
      back.popped();
      settle();
    },
    /** Another screen, such as Sign in, takes the player's place. */
    away() {
      detach();
      entries.splice(++index, entries.length, null);
      settle();
    },
    come() {
      view = back.page();
      detach = back.attach(show);
      settle();
    },
    widen() {
      detach();
      back.release();
      settle();
    },
    narrow() {
      detach = back.attach(show);
      back.visit(view);
      settle();
    },
    /** A press that brings the player back before the Back handler has heard of it, as Next.js does. */
    pressBack() {
      index--;
      view = back.page();
      detach = back.attach(show);
      microtasks();
      back.popped();
      settle();
    },
  };
}

test("walk keeps one of each level, with Home first", () => {
  assert.deepEqual(walk(["home"], "search"), ["home", "search"]);
  assert.deepEqual(walk(["home", "search"], "home"), ["home"]);
  assert.deepEqual(walk(["home", "search", "library"], "search"), ["home", "search"]);
  assert.deepEqual(walk(["home", "search"], "search"), ["home", "search"]);
  assert.deepEqual(walk(["home", "library", "likes"], "history"), ["home", "library", "history"]);
  assert.deepEqual(walk(["home", "library", "likes"], "library"), ["home", "library"]);
});

test("Back closes the top pop-up, then the playlist, then goes back a page, then leaves", () => {
  const w = world();
  const closed: string[] = [];
  w.open("search", "library");
  w.layer("playlist", closed);
  w.layer("question", closed);
  assert.equal(w.steps(), 4);

  w.press();
  assert.deepEqual(closed, ["question"]);
  w.press();
  assert.deepEqual(closed, ["question", "playlist"]);
  assert.equal(w.view(), "library");
  w.press();
  assert.equal(w.view(), "search");
  w.press();
  assert.equal(w.view(), "home");
  assert.equal(w.left(), false);
  w.press();
  assert.equal(w.left(), true);
});

test("the same page again adds no step, and switching back and forth does not pile up", () => {
  const w = world();
  w.open("search", "search");
  assert.equal(w.steps(), 1);
  w.open("home", "search", "home", "search");
  assert.equal(w.steps(), 1);
  w.open("library", "search");
  assert.equal(w.steps(), 1);
});

test("a pop-up closed with its own button leaves no step behind", () => {
  const w = world();
  w.open("search");
  const remove = w.layer("settings", []);
  assert.equal(w.steps(), 2);
  remove();
  w.settle();
  assert.equal(w.steps(), 1);
  w.press();
  assert.equal(w.view(), "home");
});

test("one pop-up taking another's place keeps one step", () => {
  const w = world();
  const closed: string[] = [];
  const remove = w.layer("info", closed);
  remove();
  w.layer("settings", closed);
  assert.equal(w.steps(), 1);
  w.press();
  assert.deepEqual(closed, ["settings"]);
});

test("Forward opens nothing again", () => {
  const w = world();
  w.open("search");
  w.press();
  w.forward();
  assert.equal(w.view(), "home");
  assert.equal(w.steps(), 0);
});

test("coming back from another screen returns to the page that was left", () => {
  const w = world();
  w.open("account");
  w.away();
  w.press();
  w.come();
  assert.equal(w.view(), "account");
  assert.equal(w.steps(), 1);
  w.press();
  assert.equal(w.view(), "home");
});

test("after signing in, the next press still does one step", () => {
  const w = world();
  w.open("account");
  w.away();
  w.come(); // the sign-in entry was replaced with the player, so it has no count yet
  assert.equal(w.view(), "account");
  w.press();
  w.press();
  assert.equal(w.view(), "home");
});

test("a wider window gives its steps back", () => {
  const w = world();
  w.open("search", "library");
  w.widen();
  assert.equal(w.steps(), 0);
});

test("a press that brings the player back counts once", () => {
  const w = world();
  w.open("account");
  w.away();
  w.pressBack();
  assert.equal(w.view(), "account");
  assert.equal(w.steps(), 1);
});

test("a window made narrow again is on the same page, with a step behind it", () => {
  const w = world();
  w.open("history");
  w.widen();
  w.narrow();
  assert.equal(w.view(), "history");
  assert.equal(w.steps(), 1);
});
