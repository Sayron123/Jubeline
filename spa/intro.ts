import { desktop, invoke } from "@/features/dev/bridge";
import { grab } from "@/features/dev/window";

/** Matches the end of `intro-out` in intro.css. */
const LENGTH = 1200;
/** With "reduce motion" on the logo stands still, so it is shown for less time. */
const STILL = 600;

/** Window buttons, as lucide draws them (features/dev/bar.tsx). */
const BUTTONS = [
  ["minimize", "Minimize", "M5 12h14"],
  ["close", "Close", "M18 6 6 18M6 6l12 12"],
] as const;

/**
 * Runs the opening animation that index.html already shows. Call once, before the app renders: it never
 * waits for the app and the app never waits for it. While it is up `root` is inert, so nothing under the
 * logo can be pressed, focused or read out. It ends on a timer (no animation event needed), on a click,
 * tap or key, and as soon as a video player appears, because YouTube may not play under a cover.
 *
 * Plays once per app start: a full reload inside the app, as after switching accounts, skips it.
 *
 * @param root - the element the app renders into
 * @returns ends the intro at once. Safe to call again.
 */
export function playIntro(root: HTMLElement): () => void {
  const intro = document.getElementById("intro");
  const html = document.documentElement;
  if (!intro || "noIntro" in html.dataset) {
    intro?.remove();
    return () => {};
  }
  try {
    sessionStorage.setItem("jubeline:intro", "1");
  } catch {}

  root.inert = true;
  // A remote command or a media key can start a song at any time.
  const watch = new MutationObserver(() => {
    if (root.querySelector("iframe")) end();
  });
  watch.observe(root, { childList: true, subtree: true });

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = setTimeout(end, still ? STILL : LENGTH);
  intro.addEventListener("click", skip);
  window.addEventListener("keydown", key, true);
  if (desktop()) intro.append(bar());

  function skip(ev: Event) {
    if (!(ev.target as Element).closest(".intro-bar")) end();
  }

  function key(ev: KeyboardEvent) {
    // System shortcuts such as Alt+F4 still work, and Enter or Space still press a focused window button.
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if ((ev.key === "Enter" || ev.key === " ") && (ev.target as Element).closest(".intro-bar")) return;
    // The key only skips: Space must not also start the song underneath.
    ev.preventDefault();
    ev.stopImmediatePropagation();
    end();
  }

  function end() {
    if (!intro!.isConnected) return;
    clearTimeout(timer);
    watch.disconnect();
    window.removeEventListener("keydown", key, true);
    intro!.remove();
    root.inert = false;
    rememberTheme(html.dataset.theme);
  }

  return end;
}

/**
 * Keeps a light theme for the next start's first frame. Dark is the app's default, so it needs no note.
 * Someone whose theme follows the system gets the previous one for one start after the system changes.
 *
 * @param theme - what the settings put on <html> by now, if they have
 */
function rememberTheme(theme: string | undefined) {
  try {
    if (theme === "light") localStorage.setItem("jubeline:intro-theme", theme);
    else if (theme === "dark") localStorage.removeItem("jubeline:intro-theme");
  } catch {}
}

/** The frameless desktop window's drag strip, with minimize and close. */
function bar() {
  const strip = document.createElement("div");
  strip.className = "intro-bar";
  // grab() reads only button, target and detail, which the DOM event has as React's does.
  strip.addEventListener("mousedown", (ev) => grab(ev as unknown as React.MouseEvent));
  for (const [command, label, path] of BUTTONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
    button.addEventListener("click", () => void invoke(command).catch(() => {}));
    strip.append(button);
  }
  return strip;
}
