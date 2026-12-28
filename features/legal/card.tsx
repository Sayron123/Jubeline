"use client";

import type { ReactNode } from "react";
import { Minus, X } from "lucide-react";
import { invoke, useDesktop } from "@/features/dev/bridge";
import { grab } from "@/features/dev/window";
import { Link } from "@/shared/nav";
import { Btn, Icn } from "@/shared/ui";
import { agree } from "./use-agreed";
import "./card.css";

/** Outside the component, so the ref stays the same and takes the focus once. */
export const focus = (el: HTMLElement | null) => el?.focus({ preventScroll: true });

/** Asks to agree to the privacy policy and the terms. Only the button takes it away. */
export default function AgreeCard() {
  return (
    <section className="agree-card" role="dialog" aria-labelledby="agree-title" aria-describedby="agree-text" tabIndex={-1} ref={focus}>
      <img src="/mascots/chill.webp" alt="" width={92} height={92} />
      <h2 id="agree-title">Welcome to Jubeline</h2>
      <div id="agree-text">
        <p className="agree-soft">
          Jubeline works with YouTube. It saves your songs and playlists on this device, and in your account if you sign
          in.
        </p>
        <p>
          Please read and agree to our{" "}
          <Link href="/privacy" target="_blank">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" target="_blank">
            Terms
          </Link>
          , which include{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">
            YouTube’s Terms of Service
          </a>
          .
        </p>
      </div>
      <Btn className="solid" onClick={agree}>
        Agree and continue
      </Btn>
      {/* The apps have no address bar, so this is their only way to delete an account without agreeing. */}
      <p className="agree-soft agree-more">
        You can open <Link href="/settings">Settings</Link> without agreeing.
      </p>
    </section>
  );
}

/**
 * Holds a card over the sleeping player. It is no `showModal()` and has no Back step: the desktop app's window must still
 * move and close, and Back must still leave the page. The player behind it is `inert` instead.
 */
export function Over({ className = "", children }: { className?: string; children: ReactNode }) {
  const native = useDesktop();
  return (
    <div className={"agree " + className}>
      {native && (
        <div className="agree-bar" onMouseDown={(ev) => grab(ev)}>
          <button type="button" className="tool" aria-label="Minimize" title="Minimize" onClick={() => void invoke("minimize")}>
            <Icn icon={Minus} />
          </button>
          <button type="button" className="tool" aria-label="Close" title="Close" onClick={() => void invoke("close")}>
            <Icn icon={X} />
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

export const AgreeOver = () => (
  <Over>
    <AgreeCard />
  </Over>
);
