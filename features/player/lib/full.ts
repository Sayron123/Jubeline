/*
 * Turning full screen on and off, in the right order however fast the presses come. No browser code, so it can be
 * tested. ../hooks/full.ts connects it to the page.
 *
 * The browser takes a moment for each change, and on its own it can also say no or leave (Escape, Android's Back). A
 * press therefore only notes what is wanted. One loop then makes changes, one at a time, until the screen matches.
 */

/** What is needed of the browser. */
export type Host = {
  /** Whether anything of the page fills the screen now. */
  on: () => boolean;
  /** Both end when the change is done, and reject when the browser refuses. */
  enter: () => Promise<void>;
  leave: () => Promise<void>;
};

/** YouTube's own full screen can lie on top of ours, and each `leave` ends one of them. More tries would mean a fault. */
const TRIES = 4;

export function makeFull(host: Host) {
  let want = false;
  let busy = false;

  async function settle() {
    if (busy) return;
    busy = true;
    try {
      for (let i = 0; i < TRIES && want !== host.on(); i++) await (want ? host.enter() : host.leave());
    } catch {
      // Refused. The screen stays as it is, and the next press starts from there.
    } finally {
      busy = false;
    }
  }

  return {
    /** Changes to the other state. While a change is under way, that is the other one of what was last wanted. */
    toggle() {
      want = !(busy ? want : host.on());
      return settle();
    },
    leave() {
      want = false;
      return settle();
    },
  };
}
