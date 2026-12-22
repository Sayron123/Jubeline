import { desktop, invoke } from "./bridge";

/**
 * Whether desktop windows pop Puff out over their top edge: Windows only, as in
 * desktop/src-tauri/src/shape.rs (macOS keeps the opaque window). False on the website.
 */
export const popOut = () => desktop() && navigator.userAgent.includes("Windows");

/** Extra room around Puff's box, for its hover growth and the drop-in animation's last frames. */
const PAD = 6;

/**
 * Ref callback that keeps a see-through window's shape on the player: `.widget` (this element, or the one
 * inside it) from its top edge down, plus Puff's box (`.buddy`). Windows draws and clicks
 * only that shape, so the strip beside Puff lets clicks through. Measures again when the player is resized,
 * when Puff is dragged, shown or hidden, and after its drop-in animation; sends only changes. Gives the
 * whole window back on cleanup, when the app goes to another page by its own links. A full page load or a
 * reload skips cleanup: Rust gives the window back then (on_page_load in desktop/src-tauri/src/site.rs).
 *
 * Assumes the web view fills the window, so page pixels times devicePixelRatio are window pixels.
 */
export function shapeTo(el: HTMLElement | null) {
  const body = el?.classList.contains("widget") ? el : el?.querySelector<HTMLElement>(".widget");
  if (!el || !body) return;
  let last = "";
  let frame = 0;
  const measure = () => {
    frame = 0;
    const k = devicePixelRatio;
    const top = Math.max(0, Math.round(body.getBoundingClientRect().top * k));
    const b = body.querySelector(".buddy")?.getBoundingClientRect();
    // Puff only counts while it pokes out above the player; inside the bar it is covered already.
    const puff =
      top > 0 && b && b.width > 0
        ? [
            Math.max(0, Math.floor((b.left - PAD) * k)),
            Math.max(0, Math.floor((b.top - PAD) * k)),
            Math.ceil((b.width + 2 * PAD) * k),
            Math.ceil((b.height + 2 * PAD) * k),
          ]
        : null;
    const args = { top, puff };
    const key = JSON.stringify(args);
    if (key === last) return;
    last = key;
    invoke("shape", args).catch(() => (last = ""));
  };
  const soon = () => {
    frame ||= requestAnimationFrame(measure);
  };
  const sized = new ResizeObserver(soon);
  sized.observe(body);
  const moved = new MutationObserver(soon);
  moved.observe(body.querySelector(".bar") ?? body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  body.addEventListener("animationend", soon);
  soon();
  return () => {
    cancelAnimationFrame(frame);
    sized.disconnect();
    moved.disconnect();
    body.removeEventListener("animationend", soon);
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
