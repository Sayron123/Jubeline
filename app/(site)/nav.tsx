"use client";

import Link from "next/link";
import Brand from "@/shared/ui/brand";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { useAuth } from "@/features/auth/auth";
import { platforms, systems } from "@/shared/lib/dl";
import { Os } from "./os";

export default function Nav() {
  const { usr } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const download = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    setMenu(false);
  }

  useEffect(() => {
    function outside(ev: PointerEvent) {
      if (!bar.current?.contains(ev.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  return (
    <header
      className="site-bar"
      ref={bar}
      onBlur={(ev) => {
        if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) close();
      }}
      onClick={(ev) => {
        if ((ev.target as Element).closest("a")) close();
      }}
      onKeyDown={(ev) => {
        if (ev.key !== "Escape") return;
        if (menu) {
          setMenu(false);
          download.current?.focus();
        } else if (open) {
          close();
          toggle.current?.focus();
        }
      }}
    >
      <Link className="wordmark" aria-label="Jubeline home" href="/">
        <Brand />
      </Link>
      <button
        className="site-toggle"
        ref={toggle}
        aria-label="Navigation"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => {
          setOpen(!open);
          setMenu(false);
        }}
      >
        {open ? <X /> : <Menu />}
      </button>
      <nav id="site-nav" className="site-nav" data-open={open} aria-label="Main">
        <Link href="/">Home</Link>
        <Link href="/#features">Features</Link>
        <Link href="/docs">Docs</Link>
        <div
          className="site-drop"
          onBlur={(ev) => {
            if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) setMenu(false);
          }}
        >
          <button ref={download} onClick={() => setMenu(!menu)} aria-expanded={menu}>
            Download <ChevronDown size={15} aria-hidden="true" />
          </button>
          {menu && (
            <div className="glass site-menu">
              {platforms.map((os) => (
                <Link href={"/download#" + os} key={os}>
                  <Os os={os} />
                  {systems[os]}
                </Link>
              ))}
              <Link href="/download">
                All downloads <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </nav>
      <div className="site-auth">
        {usr ? (
          <>
            <Link className="site-avatar" href="/settings" aria-label={"Account settings for " + usr.email}>
              {usr.email.slice(0, 1).toUpperCase() || "J"}
            </Link>
            <Link className="site-btn" href="/player">
              Open app <ArrowUpRight size={17} />
            </Link>
          </>
        ) : (
          <Link className="site-btn" href="/login">
            Sign in <ArrowUpRight size={17} />
          </Link>
        )}
      </div>
    </header>
  );
}
