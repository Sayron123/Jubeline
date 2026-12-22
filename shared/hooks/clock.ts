"use client";

import { useCallback, useSyncExternalStore } from "react";

/** The current time in ms, rounded down to `step`. Renders again on every step. 0 while rendering on the server. */
export function useNow(step: number): number {
  const watch = useCallback(
    (tell: () => void) => {
      const timer = setInterval(tell, step);
      return () => clearInterval(timer);
    },
    [step],
  );
  return useSyncExternalStore(
    watch,
    () => Math.floor(Date.now() / step) * step,
    () => 0,
  );
}
