import { useRef, useState } from "react";
import { clearOf, fits, onRoom } from "../lib/phone";

/** What the rule needs from the player, from its latest render. */
type Player = {
  /** Read live: a song plays or loads. */
  sounding: () => boolean;
  pause: () => void;
  resume: () => void;
};

/**
 * Pauses the music while the video has no room on the screen (onRoom in ../lib/phone.ts). `watch` does only that, for
 * the website on a PC. `fit` also fits the phone layout into the part of the screen that is free, and sets these on
 * <html>, for styles/phone.css:
 *
 * - `data-phone`: the phone layout is on screen.
 * - `--view` and `--view-top`: height and top of the free part. The keyboard makes it smaller, and Safari also moves it.
 * - `--clear-top` and `--clear-left`: the space pop-ups leave free, so they never cover the video.
 */
function makeRoom(player: () => Player) {
  let shell: HTMLElement | null = null;
  let held = false;
  const root = () => document.documentElement.style;
  const set = (name: string, px: number) => {
    const value = Math.round(px * 100) / 100 + "px";
    if (root().getPropertyValue(name) !== value) root().setProperty(name, value);
  };

  /** Looks where the video is now. Call it when music starts, too: that can happen while there is no room. */
  function check() {
    if (!shell) return;
    const el = shell.querySelector(".screen");
    // In full screen the page is behind the video, and nothing on it matters. YouTube's own full screen is only its
    // frame, which then has the whole screen while the place it came from stays as small as it was.
    const top = document.fullscreenElement;
    const page = top ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : shell.getBoundingClientRect();
    const video = (top && el?.contains(top) ? top : el)?.getBoundingClientRect() ?? null;
    if (!top && shell.matches(".phone")) {
      const clear = clearOf(video, page);
      set("--clear-top", clear.top);
      set("--clear-left", clear.left);
      // When the keyboard opens the page gets smaller, and the field can end up below its edge.
      const field = document.activeElement;
      if (field?.matches("input, textarea") && shell.contains(field)) field.scrollIntoView({ block: "nearest" });
    }
    const r = onRoom(!video || fits(video, page), { sounding: player().sounding(), held });
    held = r.held;
    if (r.step === "pause") player().pause();
    else if (r.step === "resume") player().resume();
  }

  /** Looks again whenever the page or a part around the video changes size, until the returned function is called. */
  function observe(el: HTMLElement) {
    shell = el;
    const eye = new ResizeObserver(check);
    eye.observe(el);
    for (const part of el.querySelectorAll(".deck, .stack")) eye.observe(part);
    return () => {
      eye.disconnect();
      shell = null;
      if (held) {
        held = false;
        player().resume();
      }
    };
  }

  /** A ref for the outermost element of the website's layout on a PC. */
  const watch = (el: HTMLElement | null) => (el ? observe(el) : undefined);

  /** A ref for the outermost element of the phone layout. */
  function fit(el: HTMLElement | null) {
    const view = window.visualViewport;
    if (!el || !view) return;
    document.documentElement.dataset.phone = "";
    const measure = () => {
      if (view.scale > 1.01) return; // zoomed in with two fingers: the page keeps its size
      set("--view", view.height);
      set("--view-top", view.offsetTop);
    };
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    const leave = observe(el);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
      delete document.documentElement.dataset.phone;
      for (const name of ["--view", "--view-top", "--clear-top", "--clear-left"]) root().removeProperty(name);
      leave();
    };
  }

  return { fit, watch, check };
}

/** The functions stay the same for as long as the player is on the page. */
export function useRoom(latest: Player) {
  const now = useRef(latest);
  now.current = latest;
  const [room] = useState(() => makeRoom(() => now.current));
  return room;
}
