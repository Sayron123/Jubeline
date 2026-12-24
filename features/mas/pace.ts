/** How often a mascot looks for its next drawing on phones, in ms. Most drawings stay up longer than this. */
const STEP = 100;

/**
 * Runs `tick` for as long as a mascot is on the page.
 *
 * @param tick - draws what belongs on the canvas at `now`
 * @param slow - phones and tablets: a few times a second, and not at all while the mascot is scrolled away or the page
 *   is hidden. Otherwise on every frame, which browsers stop by themselves while the page is hidden.
 * @returns stops it
 */
export function pace(el: Element, tick: (now: number) => void, slow: boolean) {
  if (!slow) {
    let raf = requestAnimationFrame(function run(now) {
      raf = requestAnimationFrame(run);
      tick(now);
    });
    return () => cancelAnimationFrame(raf);
  }
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = watchSeen(el, (seen) => {
    clearInterval(timer);
    if (!seen) return;
    tick(performance.now());
    timer = setInterval(() => tick(performance.now()), STEP);
  });
  return () => {
    clearInterval(timer);
    stop();
  };
}

/** Tells `changed` when an element comes on screen or leaves it. A hidden page counts as off screen. */
export function watchSeen(el: Element, changed: (seen: boolean) => void) {
  let near = false;
  let last = false;
  const check = () => {
    const seen = near && !document.hidden;
    if (seen === last) return;
    last = seen;
    changed(seen);
  };
  const eye = new IntersectionObserver((entries) => {
    near = entries[entries.length - 1].isIntersecting;
    check();
  });
  eye.observe(el);
  document.addEventListener("visibilitychange", check);
  return () => {
    eye.disconnect();
    document.removeEventListener("visibilitychange", check);
  };
}
