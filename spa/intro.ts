import { desktop, invoke } from "@/features/dev/bridge";
import { grab } from "@/features/dev/window";

const INTRO_OUT_END_MS = 1200;
const REDUCED_MOTION_MS = 600;

const WINDOW_BUTTONS = [
  ["minimize", "Minimize", "M5 12h14"],
  ["close", "Close", "M18 6 6 18M6 6l12 12"],
] as const;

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
  const stopWatching = endWhenPlayerAppears(root, end);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = setTimeout(end, still ? REDUCED_MOTION_MS : INTRO_OUT_END_MS);
  intro.addEventListener("click", skipOnClick);
  window.addEventListener("keydown", skipOnKey, true);
  if (desktop()) intro.append(windowTitleBar());

  function skipOnClick(ev: Event) {
    if (!(ev.target as Element).closest(".intro-bar")) end();
  }

  function skipOnKey(ev: KeyboardEvent) {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if ((ev.key === "Enter" || ev.key === " ") && (ev.target as Element).closest(".intro-bar")) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    end();
  }

  function end() {
    if (!intro!.isConnected) return;
    clearTimeout(timer);
    stopWatching();
    window.removeEventListener("keydown", skipOnKey, true);
    intro!.remove();
    root.inert = false;
    // The card that asks to agree (features/legal/card.tsx) could not take the focus while the page was inert.
    root.querySelector<HTMLElement>(".agree-card")?.focus({ preventScroll: true });
    rememberThemeForNextStart(html.dataset.theme);
  }

  return end;
}

function endWhenPlayerAppears(root: HTMLElement, end: () => void) {
  // YouTube forbids anything in front of its player: https://developers.google.com/youtube/terms/required-minimum-functionality
  const watch = new MutationObserver(() => {
    if (root.querySelector("iframe")) end();
  });
  watch.observe(root, { childList: true, subtree: true });
  return () => watch.disconnect();
}

function rememberThemeForNextStart(theme: string | undefined) {
  try {
    if (theme === "light") localStorage.setItem("jubeline:intro-theme", theme);
    else if (theme === "dark") localStorage.removeItem("jubeline:intro-theme");
  } catch {}
}

function windowTitleBar() {
  const strip = document.createElement("div");
  strip.className = "intro-bar";
  strip.addEventListener("mousedown", (ev) => grab(ev as unknown as React.MouseEvent));
  for (const [command, label, path] of WINDOW_BUTTONS) {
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
