const EASE = { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

/** The parts of a tile: its picture, its name and the line under it. */
const partsOf = (tile: Element) => [...tile.querySelectorAll<HTMLElement>(".ph-art, strong, small")];

/**
 * Lets the library's tiles glide from their old places to their new ones, for example from a list to a grid.
 * Call it before the change, and what it returns after the new layout is on the page. Pictures also change their size.
 * Text only moves, because stretched letters look wrong. The page cuts everything off below the video.
 */
export function glide(list: HTMLElement | null) {
  if (!list) return;
  // A second press can come during the first movement, so this is where things are right now.
  const before = new Map([...list.children].map((tile) => [tile, partsOf(tile).map((part) => part.getBoundingClientRect())]));
  return () => {
    // Everything is measured before anything moves, or each tile would cost a layout of its own.
    for (const tile of before.keys()) for (const part of partsOf(tile)) part.getAnimations().forEach((a) => a.cancel());
    const moves = [...before].flatMap(([tile, was]) => partsOf(tile).map((part, i) => ({ part, from: was[i], to: part.getBoundingClientRect() })));
    for (const { part, from, to } of moves) {
      const seen = (box: DOMRect) => box.bottom > 0 && box.top < innerHeight;
      if (!to.width || !from.width || (!seen(from) && !seen(to))) continue;
      const translate = `${from.left - to.left}px ${from.top - to.top}px`;
      const picture = part.classList.contains("ph-art");
      part.animate(
        picture
          ? { translate: [translate, "0 0"], scale: [String(from.width / to.width), "1"], transformOrigin: ["0 0", "0 0"] }
          : { translate: [translate, "0 0"], opacity: [0.3, 1] },
        EASE,
      );
    }
  };
}
