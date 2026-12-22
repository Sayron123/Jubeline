import { desktop, invoke } from "./bridge";

/**
 * Whether desktop windows pop Puff out over their top edge: Windows only, as in
 * desktop/src-tauri/src/shape.rs (macOS keeps the opaque window). False on the website.
 */
export const popOut = () => desktop() && navigator.userAgent.includes("Windows");

/**
 * Extra room around Puff's resting box, as a share of its size. While any of Puff is above the player,
 * the drop-in animation (buddy-in in styles/player.css) has it at most 12% wider on each side than where it
 * lands, and hovering adds 2.5%. Its overshoot only lifts Puff past the window's own top edge.
 */
const ROOM = 0.15;

/**
 * Where Puff will rest, in page pixels: its box without the animation's or the hover's `transform`, which
 * getBoundingClientRect includes. Both only scale and move it about its centre (the default transform-origin),
 * so the live box's centre minus the move is the resting centre, and its size over the scale the resting size.
 * The `translate` property that places Puff is kept: getComputedStyle's `transform` doesn't include it.
 */
function resting(el: Element) {
  const live = el.getBoundingClientRect();
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  const scale = Math.hypot(m.a, m.b) || 1;
  const width = live.width / scale;
  const height = live.height / scale;
  const x = live.left + live.width / 2 - m.e;
  const y = live.top + live.height / 2 - m.f;
  return { left: x - width / 2, top: y - height / 2, width, height };
}

/**
 * Ref callback that keeps a see-through window's shape on the player: `.widget` (this element, or the one
 * inside it) from its top edge down, plus Puff's box (`.buddy`). Windows draws and clicks
 * only that shape, so the strip beside Puff lets clicks through. Puff's box is where it will rest, so it is
 * right from the first frame of its drop-in animation. Measures again when the player is resized or changes
 * class (the mini player), and when Puff is dragged, shown or hidden; sends only changes. It measures as
 * soon as an observer fires, which is after the page changed but before that frame is painted, so the shape
 * leaves for Windows as early as it can, and a new Puff shows only once it has arrived. Gives the
 * whole window back on cleanup, when the app goes to another page by its own links. A full page load or a
 * reload skips cleanup: Rust gives the window back then (on_page_load in desktop/src-tauri/src/site.rs).
 *
 * Assumes the web view fills the window, so page pixels times devicePixelRatio are window pixels.
 */
export function shapeTo(el: HTMLElement | null) {
  const body = el?.classList.contains("widget") ? el : el?.querySelector<HTMLElement>(".widget");
  if (!el || !body) return;
  let last = "";
  const measure = () => {
    const k = devicePixelRatio;
    const top = Math.max(0, Math.round(body.getBoundingClientRect().top * k));
    const buddy = body.querySelector<HTMLElement>(".buddy");
    const b = buddy && resting(buddy);
    const pad = b ? Math.max(6, b.width * ROOM) : 0;
    // Puff only counts while it pokes out above the player; inside the bar it is covered already.
    const puff =
      top > 0 && b && b.width > 0
        ? [
            Math.max(0, Math.floor((b.left - pad) * k)),
            Math.max(0, Math.floor((b.top - pad) * k)),
            Math.ceil((b.width + 2 * pad) * k),
            Math.ceil((b.height + 2 * pad) * k),
          ]
        : null;
    const args = { top, puff };
    const key = JSON.stringify(args);
    // A new Puff stays hidden (.cut .buddy in styles/player.css) until Windows has its box: the trip to Rust
    // takes several ms, a frame or more at high refresh rates. Shown after a failed call too, never kept hidden.
    const show = () => buddy?.setAttribute("data-shaped", "");
    if (key === last) return show();
    last = key;
    invoke("shape", args)
      .catch(() => (last = ""))
      .finally(show);
  };
  const sized = new ResizeObserver(measure);
  sized.observe(body);
  const moved = new MutationObserver(measure);
  moved.observe(body.querySelector(".bar") ?? body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  moved.observe(body, { attributes: true, attributeFilter: ["class"] });
  measure();
  return () => {
    sized.disconnect();
    moved.disconnect();
    invoke("shape", { top: 0, puff: null }).catch(() => {});
  };
}

const edges = ["nw", "n", "ne"] as const;

/**
 * Grips along the player's top edge, for a see-through window: the system's own resize edge is at the
 * window's top, in the strip above the player, which is outside the window's shape.
 */
export function TopEdge() {
  return (
    <>
      {edges.map((edge) => (
        <div
          key={edge}
          className={"edge " + edge}
          aria-hidden="true"
          onMouseDown={(ev) => {
            if (ev.button !== 0) return;
            ev.preventDefault();
            invoke("resize_top", { edge }).catch(() => {});
          }}
        />
      ))}
    </>
  );
}
