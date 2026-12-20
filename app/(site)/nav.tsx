"use client";

import Link from "next/link";
import Brand from "@/shared/ui/brand";
import { useEffect, useRef, useState, type CSSProperties } from "react";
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
  const lane = useRef<HTMLElement>(null);
  const away = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pill, setPill] = useState<CSSProperties | null>(null);

  function slide(el: Element | null) {
    const box = lane.current;
    if (!el || !box || !(el instanceof HTMLElement)) return;
    clearTimeout(away.current);
    setPill({ transform: `translateX(${el.offsetLeft}px)`, width: el.offsetWidth, opacity: 1 });
  }

  function hide() {
    clearTimeout(away.current);
    away.current = setTimeout(() => setPill((p) => (p ? { ...p, opacity: 0 } : p)), 120);
  }

  function close() {
    setOpen(false);
    setMenu(false);
  }

  useEffect(() => {
    const el = bar.current;
    const edge = () => el?.toggleAttribute("data-stuck", window.scrollY > 8);
    edge();
    window.addEventListener("scroll", edge, { passive: true });
    return () => window.removeEventListener("scroll", edge);
  }, []);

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
      <nav
        id="site-nav"
        className="site-nav"
        data-open={open}
        aria-label="Main"
        ref={lane}
        onPointerOver={(ev) => slide((ev.target as Element).closest(".site-nav > a, .site-drop"))}
        onFocus={(ev) => slide(ev.target.closest(".site-nav > a, .site-drop"))}
        onPointerLeave={() => {
          hide();
          setMenu(false);
        }}
      >
        <span className="nav-pill" aria-hidden="true" style={pill ?? undefined} />
        <Link href="/">Home</Link>
        <Link href="/#features">Features</Link>
        <Link href="/docs">Docs</Link>
        <div
          className="site-drop"
          onPointerEnter={(ev) => ev.pointerType === "mouse" && setMenu(true)}
          onBlur={(ev) => {
            if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) setMenu(false);
          }}
        >
          <button ref={download} onClick={() => setMenu(!menu)} aria-expanded={menu}>
            Download <ChevronDown size={15} aria-hidden="true" />
          </button>
          {menu && (
            <div className="glass site-menu" role="menu">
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
