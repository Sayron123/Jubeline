/*
 * Back in the phone layout: the browser's Back button and gesture, and Android's. No browser code, so it can be
 * tested. ../ui/back.tsx connects it to the page.
 *
 * The browser's history only counts: each entry says how many steps are under it. What one step closes is decided
 * here, at the moment Back is pressed: the top pop-up or the open playlist, else the page goes back.
 */
import type { View } from "./phone";

/** The parts of the library sit on one level, so changing between them adds no step. */
const level = (view: View) =>
  view === "playlists" || view === "likes" || view === "following" || view === "history" || view === "queue" ? "part" : view;

/**
 * The pages Back goes through after going to `to`. Home is always first, and no level is there twice: going to
 * a page that is already in the trail drops everything after it. So Home, Search, Home, Search stays two long.
 */
export function walk(trail: View[], to: View): View[] {
  if (to === "home") return ["home"];
  const at = trail.findIndex((view) => level(view) === level(to));
  return [...(at < 0 ? trail : trail.slice(0, at)), to];
}

/** What is needed of the browser. */
export type Host = {
  /** The count on the current history entry, or null on an entry that has none. */
  read: () => number | null;
  /** Adds an entry with this count, at the same address. */
  push: (count: number) => void;
  /** Puts this count on the current entry. */
  stamp: (count: number) => void;
  /** `history.go`. It reports back later, through `popped`. */
  go: (by: number) => void;
  /** Runs a function after the current task, so that changes made together count once. */
  later: (run: () => void) => void;
  /** Runs a function in a task of its own, when the event being handled is over. */
  after: (run: () => void) => void;
};

export function makeBack(host: Host) {
  let trail: View[] = ["home"];
  const layers: { close: () => void }[] = [];
  /** Shows a page. Null while the phone layout is not on screen. */
  let show: ((view: View) => void) | null = null;
  let ready = false;
  /** The steps were given back, so the entry the browser is on says nothing about what is open. */
  let released = false;
  /** The count of the entry the browser is on. */
  let at = 0;
  /** A `go` of our own has not reported back yet. */
  let moving = false;
  let queued = false;

  const depth = () => trail.length - 1 + layers.length;
  const top = () => trail[trail.length - 1];

  function move(to: number) {
    moving = true;
    host.go(to - at);
    at = to;
  }

  /** Makes the history as long as what is open. */
  function sync() {
    if (queued) return;
    queued = true;
    host.later(() => {
      queued = false;
      if (!ready || moving) return;
      while (at < depth()) host.push(++at);
      if (at > depth()) move(depth());
    });
  }

  return {
    page: top,

    /** The page on screen changed, by any means. */
    visit(view: View) {
      trail = walk(trail, view);
      sync();
    },

    /** Something that Back closes is on screen. The returned function says that it is gone. */
    add(close: () => void) {
      const layer = { close };
      layers.push(layer);
      sync();
      return () => {
        const i = layers.indexOf(layer);
        if (i < 0) return; // Back closed it, so it is counted already
        layers.splice(i, 1);
        sync();
      };
    },

    /** The browser went to another entry. */
    popped() {
      if (moving) {
        moving = false;
        sync();
        return;
      }
      const count = host.read();
      if (!ready || !show || count === null) return; // not one of ours, or not on screen
      at = count;
      // Forward, or an entry left over from before: there is nothing to open again.
      if (count > depth()) return move(depth());
      // The same count is a second entry for one screen, left by signing in. The press still does its step.
      for (let steps = Math.max(1, depth() - count); steps > 0; steps--) {
        const layer = layers.pop();
        if (layer) layer.close();
        else if (trail.length > 1) {
          trail.pop();
          show(top());
        }
      }
      sync();
    },

    /** The phone layout is on screen. The returned function says that it is gone. */
    attach(onShow: (view: View) => void) {
      show = onShow;
      // Not sooner: Next.js can put the player back during a Back press that this would then count again.
      host.after(() => {
        if (show !== onShow) return;
        ready = true;
        const count = host.read();
        if (count === null || released) {
          at = released ? (count ?? 0) : depth();
          released = false;
          if (count === null) host.stamp(at);
        } else {
          at = count;
          // Back was pressed on another screen, so pages were left behind.
          if (count < depth()) {
            while (trail.length > 1 && depth() > count) trail.pop();
            onShow(top());
          }
          // The page was loaded again, so what the entries above stood for is forgotten.
          if (count > depth()) move(depth());
        }
        sync();
      });
      // Another screen, such as Sign in, may take its place. The trail stays for the way back.
      return () => {
        show = null;
        ready = false;
      };
    },

    /** The PC layout is on screen, for example in a window made wider. It takes no steps, so they are given back. */
    release() {
      trail = ["home"];
      released = true;
      host.later(() => {
        const count = host.read();
        if (show || !count) return;
        at = count;
        move(0);
      });
    },
  };
}
