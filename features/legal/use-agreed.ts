import { useSyncExternalStore } from "react";
import { begin } from "@/features/welcome/use-steps";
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

/** The first time, it also starts the questions for new people. */
export function agree() {
  if (agreed.isNew()) begin();
  agreed.agree();
}

/** Whether the person agreed to the privacy policy. Null on the server and while the website hydrates. */
export const useAgreed = () => useSyncExternalStore<boolean | null>(subscribe, agreed.get, () => null);
