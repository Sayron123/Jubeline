"use client";

import { Suspense, use, useCallback, useMemo, type MouseEvent } from "react";
import { compiler } from "markdown-to-jsx/react";
import Modal from "@/features/plist/modal";
import PrivacyBody from "@/features/legal/privacy";
import TermsBody from "@/features/legal/terms";
import { Tab } from "@/shared/ui";
import { siteUrl } from "@/shared/lib/site";
import { loadGuides, retryGuides, type Guide } from "./guides";
import { where } from "./links";
import "./popup.css";

export type Page = { to: "docs"; guide?: string } | { to: "privacy" | "terms"; hash?: string };

type Props = {
  page: Page;
  onPage: (page: Page) => void;
  onClose: () => void;
  onSettings: () => void;
  /** Show the player's Account tab, where sign-in and the phone remote live. */
  onAccount: () => void;
};

const names = { docs: "Docs", privacy: "Privacy", terms: "Terms" } as const;

/**
 * Docs, Privacy and Terms in one pop-up on top of the player, so the music keeps playing.
 * Links inside it stay inside it; pages of the site and outside sites open in a new tab.
 */
export default function Info({ page, onPage, onClose, onSettings, onAccount }: Props) {
  /**
   * One handler for every link in the text, so the text itself stays plain Markdown and JSX.
   * It runs on the way down (capture), before a `Link` can start its own page change.
   */
  function follow(ev: MouseEvent<HTMLElement>) {
    const a = (ev.target as Element).closest("a");
    if (!a || a.hasAttribute("data-ext") || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const href = a.getAttribute("href") ?? "";
    if (href.startsWith("#")) return; // a jump inside the same text
    const to = where(href, new URL(siteUrl("")).origin);
    if (!to) {
      if (!/^mailto:/i.test(href)) ev.preventDefault(); // only mail links may leave through the browser
      return;
    }
    ev.preventDefault();
    if (to.to === "out") window.open(to.url, "_blank", "noopener,noreferrer");
    else if (to.to === "player") onClose();
    else if (to.to === "account") {
      onClose();
      onAccount();
    }
    else if (to.to === "settings") {
      onClose();
      onSettings();
    } else if (to.to === "docs") onPage({ to: "docs", guide: to.guide });
    else onPage({ to: to.to, hash: to.hash });
  }

  return (
    <Modal title={names[page.to]} onClose={onClose} wide>
      <nav className="info-tabs" aria-label="Pop-up sections">
        {(["docs", "privacy", "terms"] as const).map((id) => (
          <Tab
            key={id}
            aria-current={page.to === id ? "page" : undefined}
            onClick={() => {
              if (id === "docs") retryGuides();
              onPage({ to: id });
            }}
          >
            {names[id]}
          </Tab>
        ))}
      </nav>
      <div className="info-scroll" key={page.to + (page.to === "docs" ? page.guide : page.hash)} role="region" aria-label={names[page.to] + " text"} tabIndex={0} onClickCapture={follow}>
        {page.to === "docs" ? (
          <Suspense fallback={<p role="status">Loading the guides…</p>}>
            <Docs guide={page.guide} onPage={onPage} />
          </Suspense>
        ) : (
          <Legal page={page} />
        )}
      </div>
    </Modal>
  );
}

function Legal({ page }: { page: Extract<Page, { to: "privacy" | "terms" }> }) {
  /** Scrolls to a part of the text such as #delete, once, when the text first appears. */
  const jump = useCallback(
    (el: HTMLElement | null) => {
      if (el && page.hash) el.querySelector("#" + CSS.escape(page.hash))?.scrollIntoView();
    },
    [page.hash],
  );
  return (
    <article className="info-prose" ref={jump}>
      {page.to === "privacy" ? <PrivacyBody /> : <TermsBody />}
    </article>
  );
}

function Docs({ guide, onPage }: { guide?: string; onPage: (page: Page) => void }) {
  const guides = use(loadGuides());
  if (!guides) return <Offline onRetry={() => { retryGuides(); onPage({ to: "docs", guide }); }} />;
  const i = Math.max(0, guides.findIndex((g) => g.href === (guide ?? "/docs")));
  return <Reader guides={guides} i={i} onPage={onPage} />;
}

function Reader({ guides, i, onPage }: { guides: Guide[]; i: number; onPage: (page: Page) => void }) {
  const cur = guides[i];
  // Compiling is slow and the player re-renders about twice a second, so do it only when the guide changes.
  const text = useMemo(() => compiler(cur.body, { disableParsingRawHTML: true }), [cur.body]);
  const prev = guides[i - 1];
  const next = guides[i + 1];
  return (
    <div className="info-docs">
      <nav aria-label="Guides">
        {guides.map((g) => (
          <a
            key={g.href}
            href={g.href}
            aria-current={g === cur ? "page" : undefined}
          >
            {g.title}
          </a>
        ))}
      </nav>
      <article className="info-prose">
        <h2>{cur.title}</h2>
        {text}
        <p className="info-more">
          {prev && <a href={prev.href}>← {prev.title}</a>}
          {next && <a href={next.href}>{next.title} →</a>}
        </p>
      </article>
    </div>
  );
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <p>
        The guides could not be loaded. Check your connection and try again, or read them{" "}
        {/* data-ext keeps this link out of the pop-up's own link handling, so it opens the hosted page */}
        <a href={siteUrl("/docs")} target="_blank" rel="noopener" data-ext="">
          on the Jubeline website
        </a>
        .
      </p>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
