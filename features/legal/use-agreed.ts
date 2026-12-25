import { useSyncExternalStore } from "react";
import { makeAgreed } from "./agree";

const agreed = makeAgreed(() => localStorage);

/** Also hears when the person agrees in another tab. */
function subscribe(tell: () => void) {
  const stop = agreed.subscribe(tell);
  window.addEventListener("storage", tell);
  return () => {
    stop();
    window.removeEventListener("storage", tell);
  };
}

export const agree = agreed.agree;

/** Whether the person agreed to the privacy policy. Null on the server and while the website hydrates. */
export const useAgreed = () => useSyncExternalStore<boolean | null>(subscribe, agreed.get, () => null);
