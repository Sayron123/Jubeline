import { useCallback, useSyncExternalStore } from "react";
import type { LinkProps } from "../shared/nav/index";
import { siteUrl } from "@/shared/lib/site";
import { screenFor } from "./routes";

/* The bundled apps' version of shared/nav, swapped in by vite.config.ts. */

function subscribe(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

function go(path: string, how: "pushState" | "replaceState") {
  window.history[how](null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** App screens open in place. Pages of the hosted site open in the system browser. */
export function Link({ href, onClick, ...props }: LinkProps) {
  const screen = screenFor(href);
  if (!screen) return <a {...props} href={siteUrl(href)} onClick={onClick} target="_blank" rel="noopener" />;
  return (
    <a
      {...props}
      href={screen}
      onClick={(ev) => {
        onClick?.(ev);
        if (ev.defaultPrevented) return;
        ev.preventDefault();
        if (screen !== screenNow()) go(screen, "pushState");
      }}
    />
  );
}

const screenNow = () => screenFor(window.location.pathname) ?? "/player";

/** The current screen. Unknown paths count as the player, so the app always has something to show. */
export function usePath(): string {
  return useSyncExternalStore(subscribe, screenNow);
}

const open = (to: string) => go(screenFor(to) ?? "/player", "pushState");
/** Opens a screen as a link would, after something else is done. */
export const useGo = () => open;

export function Redirect({ to }: { to: string }) {
  const ref = useCallback(() => {
    go(screenFor(to) ?? "/player", "replaceState");
    return () => {}; // without a cleanup React calls this again on unmount
  }, [to]);
  return <span hidden ref={ref} />;
}
