import { useCallback, useRef } from "react";
import { makeBack } from "../lib/back";
import type { View } from "../lib/phone";

/** One for the page's whole life, so the trail is still there after a visit to Sign in. */
export const back = makeBack({
  read: () => {
    const count = (window.history.state as { jubeline?: unknown } | null)?.jubeline;
    return typeof count === "number" ? count : null;
  },
  // Next.js keeps its own data in the state, and loads the page again on an entry without it.
  push: (count) => window.history.pushState({ ...window.history.state, jubeline: count }, ""),
  stamp: (count) => window.history.replaceState({ ...window.history.state, jubeline: count }, ""),
  go: (by) => window.history.go(by),
  later: (run) => queueMicrotask(run),
  after: (run) => setTimeout(run),
});

let listening = false;

type Props = { phone: boolean; view: View; onView: (view: View) => void };

/** Always on the page with the player. In the phone layout, Back goes through its pages. */
export function BackPages({ phone, view, onView }: Props) {
  const show = useRef(onView);
  show.current = onView;
  const layout = useCallback(() => {
    if (!listening) window.addEventListener("popstate", () => back.popped());
    listening = true;
    if (phone) return back.attach((to) => show.current(to));
    back.release();
    return () => {};
  }, [phone]);
  // A new function for each page, so React calls it when the page changes.
  const seen = useCallback(() => {
    if (phone) back.visit(view);
    return () => {};
  }, [phone, view]);
  return (
    <>
      <span hidden ref={seen} />
      <span hidden ref={layout} />
    </>
  );
}

/** Put inside a pop-up or an open playlist: Back closes it, the newest first. */
export function BackStep({ onBack }: { onBack: () => void }) {
  const close = useRef(onBack);
  close.current = onBack;
  const ref = useCallback(() => back.add(() => close.current()), []);
  return <span hidden ref={ref} />;
}
