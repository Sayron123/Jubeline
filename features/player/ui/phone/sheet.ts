import { useRef, useState } from "react";
import { dropFor, settle, speedOf, type Sample } from "../../lib/sheet";

/** A finger may wobble this far and still be a tap. */
const SLOP = 6;

/**
 * Moves the sheet on Home under a finger or the mouse, and keeps whether it is up. It writes to the DOM, so
 * neither a drag nor letting go renders the player: with a long queue that takes an old phone a quarter second.
 *
 * On the layout's outermost element it sets `--drop` (the way down, in pixels), `data-two` (there are two
 * positions), `data-up` and `data-glide` (they are changing), for styles/phone.css. The video moves half as far
 * as the sheet, so its lower edge is never below the sheet's top, wherever the finger is.
 *
 * @param check - looks where the video ended up (hooks/room.ts), so pop-ups stay clear of it
 */
function makeSheet(check: () => () => void) {
  let up = false;
  const listeners = new Set<() => void>();
  const isUp = () => up;
  const subscribe = (listen: () => void) => {
    listeners.add(listen);
    return () => void listeners.delete(listen);
  };

  let body: HTMLElement | null = null;
  let shell: HTMLElement | null = null;
  let drop = 0;
  let timer = 0;
  let drag: {
    x: number;
    y: number;
    /** Where the finger was when the sheet began to follow it, or null before that. */
    from: number | null;
    wasUp: boolean;
    atTop: boolean;
    grip: boolean;
    offset: number;
    samples: Sample[];
  } | null = null;

  /** The other pages keep the sheet's size, but there the list just scrolls. */
  const home = () => !!body?.querySelector(".ph-now");
  const deck = () => shell?.querySelector<HTMLElement>(".deck");

  function place(offset: number | null) {
    const video = deck();
    if (body) body.style.transform = offset === null ? "" : `translateY(${offset}px)`;
    if (video) video.style.transform = offset === null ? "" : `translateY(${offset / 2}px)`;
  }

  function landed() {
    clearTimeout(timer);
    shell?.removeAttribute("data-glide");
    check()();
  }

  /** Takes what is out of sight away from the Tab key and screen readers. */
  function hide() {
    const hidden = !up && drop > 0 && home();
    for (const part of body?.querySelectorAll(".ph-now .level, :scope > :is(h2, .panel)") ?? []) part.toggleAttribute("inert", hidden);
  }

  /** Marks the position. */
  function mark(next: boolean) {
    const changed = up !== next;
    up = next;
    shell?.toggleAttribute("data-up", up);
    if (changed) listeners.forEach((listen) => listen());
  }

  /** Puts the sheet up or down, with a small spring. Also for the handle and for Back. */
  function set(next: boolean) {
    if (!body || !shell) return;
    shell.setAttribute("data-glide", "");
    place(null);
    if (!next) {
      // What goes out of sight can't keep the focus.
      if (document.activeElement?.closest(".level, .panel")) body.querySelector<HTMLElement>(".ph-grip")?.focus({ preventScroll: true });
      body.scrollTop = 0;
    }
    mark(next);
    // With a long queue this takes a moment, so it waits until the spring is under way.
    requestAnimationFrame(() => setTimeout(hide));
    clearTimeout(timer);
    // Without motion, no transition ends.
    timer = window.setTimeout(landed, 450);
  }

  function measure() {
    const last = body?.querySelector(".ph-now .transport");
    // Away from Home the sheet keeps its size, so coming back draws the page once and in place.
    if (!body || !shell || !last) return;
    // The part that shows when the sheet is down ends under the song's buttons.
    const basics = last.getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop + 10;
    drop = dropFor(body.clientHeight - basics, { width: shell.clientWidth, height: shell.clientHeight });
    shell.style.setProperty("--drop", drop + "px");
    shell.toggleAttribute("data-two", drop > 0);
    mark(up && drop > 0);
    hide();
    if (drop && !up) body.scrollTop = 0;
    check()();
  }

  function start(x: number, y: number, at: number, target: EventTarget | null) {
    const el = target instanceof Element ? target : null;
    // A slider has its own drag.
    if (!body || !drop || !home() || !el || el.closest("input, select, textarea")) return (drag = null);
    const wasUp = up;
    drag = { x, y, from: null, wasUp, atTop: body.scrollTop <= 0, grip: !!el.closest(".ph-grip"), offset: wasUp ? 0 : drop, samples: [{ y, at }] };
  }

  /** @returns whether the sheet takes this movement, so the page must not scroll */
  function move(x: number, y: number, at: number) {
    if (!drag || !shell) return false;
    const dx = x - drag.x;
    const dy = y - drag.y;
    if (drag.from === null) {
      // Up, the list scrolls. Only the handle, or a pull down from its top, moves the sheet.
      const mine = Math.abs(dy) >= Math.abs(dx) && (!drag.wasUp || drag.grip || (drag.atTop && dy > 0));
      if (!mine) {
        if (Math.abs(dx) > SLOP || Math.abs(dy) > SLOP) drag = null;
        return false;
      }
      if (Math.abs(dy) < SLOP) return dy !== 0;
      drag.from = y;
      shell.removeAttribute("data-glide");
    }
    drag.offset = Math.max(0, Math.min(drop, (drag.wasUp ? 0 : drop) + y - drag.from));
    place(drag.offset);
    drag.samples.push({ y, at });
    return true;
  }

  /** @returns whether the sheet was dragged, so that no press follows */
  function end(at: number, cancelled = false) {
    const d = drag;
    drag = null;
    if (!d || d.from === null) return false;
    set(cancelled ? d.wasUp : settle({ offset: d.offset, drop, speed: speedOf(d.samples, at), wasUp: d.wasUp }));
    return true;
  }

  /** A ref for the element that scrolls, which is the sheet on Home. */
  function fit(el: HTMLElement | null) {
    if (!el) return;
    body = el;
    shell = el.closest<HTMLElement>(".phone");
    if (!shell) return;
    const stop = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (ev: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) =>
      el.addEventListener(type, run, { ...options, signal: stop.signal });

    on("touchstart", (ev) => (ev.touches.length === 1 ? start(ev.touches[0].clientX, ev.touches[0].clientY, ev.timeStamp, ev.target) : end(ev.timeStamp, true)), { passive: true });
    on(
      "touchmove",
      (ev) => {
        if (move(ev.touches[0].clientX, ev.touches[0].clientY, ev.timeStamp) && ev.cancelable) ev.preventDefault();
      },
      { passive: false },
    );
    on("touchend", (ev) => {
      if (end(ev.timeStamp) && ev.cancelable) ev.preventDefault();
    });
    on("touchcancel", (ev) => end(ev.timeStamp, true));

    // The same for a mouse, in a narrow window on a computer.
    on("pointerdown", (ev) => {
      if (ev.pointerType === "mouse" && !ev.button) start(ev.clientX, ev.clientY, ev.timeStamp, ev.target);
    });
    on("pointermove", (ev) => {
      if (ev.pointerType !== "mouse" || !drag) return;
      if (!ev.buttons) return void end(ev.timeStamp, true);
      if (move(ev.clientX, ev.clientY, ev.timeStamp) && drag?.from !== null) el.setPointerCapture(ev.pointerId);
    });
    on("pointerup", (ev) => {
      if (ev.pointerType !== "mouse" || !end(ev.timeStamp)) return;
      // The press that would follow a drag.
      const eat = (click: Event) => click.stopPropagation();
      el.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", eat, true));
    });
    // Down, nothing scrolls: a mouse wheel or a key would only bring the hidden part up over the buttons.
    on("scroll", () => {
      if (drop && !up && home()) el.scrollTop = 0;
    });
    on("transitionend", (ev) => {
      if (ev.target === el && ev.propertyName === "transform") landed();
    });

    const size = new ResizeObserver(measure);
    const watch = () => {
      size.disconnect();
      for (const part of [el, ...el.querySelectorAll(":scope > :is(.ph-news, .ph-now)")]) size.observe(part);
      // Before the browser lays the page out. The observer then measures it, once it has.
      hide();
    };
    // Home's controls come and go with the page. Nothing else does: measuring costs an old phone a frame or two.
    const parts = new MutationObserver((changes) => {
      const home = (node: Node) => node instanceof Element && node.matches(".ph-now");
      if (changes.some((c) => [...c.addedNodes, ...c.removedNodes].some(home))) watch();
    });
    parts.observe(el, { childList: true });
    watch();

    return () => {
      stop.abort();
      size.disconnect();
      parts.disconnect();
      clearTimeout(timer);
      place(null);
      drop = 0;
      reset();
      for (const name of ["data-two", "data-up", "data-glide"]) shell?.removeAttribute(name);
      shell?.style.removeProperty("--drop");
      body = shell = drag = null;
    };
  }

  /** Down again, at once: the next visit to Home starts there. */
  function reset() {
    mark(false);
    hide();
  }

  return { fit, set, reset, isUp, subscribe };
}

export type Sheet = ReturnType<typeof makeSheet>;

/** The same sheet for as long as the player is on the page. */
export function useSheet(check: () => void) {
  const latest = useRef(check);
  latest.current = check;
  const [sheet] = useState(() => makeSheet(() => latest.current));
  return sheet;
}
