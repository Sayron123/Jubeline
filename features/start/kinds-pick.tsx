import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Icn } from "@/shared/ui";
import { chosenLabel } from "./chosen";
import KindList from "./kind-list";
import { useChosen } from "./use-chosen";

/**
 * The dropdown with the kinds. The list opens in the page and pushes the rest down: one that floats could cover
 * YouTube's player, which YouTube forbids. It stays open while somebody chooses several.
 *
 * @param children - what stands beside the button
 */
export default function KindsPick({ children }: { children: ReactNode }) {
  const chosen = useChosen();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = chosenLabel(chosen);

  /** Runs while the list is there. */
  const closing = useCallback((list: HTMLDivElement) => {
    const stop = new AbortController();
    // A click, not the press before it: the rows move up when the list closes, and the press would miss its button.
    document.addEventListener(
      "click",
      (ev) => {
        const path = ev.composedPath();
        if (!path.includes(list) && !(btn.current && path.includes(btn.current))) setOpen(false);
      },
      { signal: stop.signal },
    );
    document.addEventListener(
      "keydown",
      (ev) => {
        if (ev.key !== "Escape" || ev.defaultPrevented) return;
        ev.preventDefault();
        setOpen(false);
        btn.current?.focus();
      },
      { signal: stop.signal },
    );
    return () => stop.abort();
  }, []);

  return (
    <section className="find-kinds" aria-label="What do you like?">
      <div className="find-ask">
        <button
          ref={btn}
          type="button"
          className="pick-btn find-pick"
          aria-label={chosen.length ? `What you like: ${label}` : undefined}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          <span>{label}</span>
          <Icn icon={ChevronDown} size={16} strokeWidth={2} className="pick-chev" />
        </button>
        {children}
      </div>
      {open && (
        <div id={id} className="find-list" ref={closing}>
          <KindList />
        </div>
      )}
      {!chosen.length && <p className="hint">Pick one or more to see the newest videos.</p>}
    </section>
  );
}
