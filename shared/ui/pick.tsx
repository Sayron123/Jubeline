"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

type Option<T extends string> = { id: T; name: ReactNode; hint?: string };

type Props<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (id: T) => void;
  label: string;
  className?: string;
};

export function Pick<T extends string>({ value, options, onChange, label, className = "" }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const current = Math.max(0, options.findIndex((o) => o.id === value));

  useEffect(() => {
    if (!open) return;
    const away = (ev: PointerEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = () => {
    setAt(current);
    setOpen(true);
  };
  const choose = (i: number) => {
    onChange(options[i].id);
    setOpen(false);
    btn.current?.focus();
  };

  return (
    <div ref={box} className={"pick " + className} data-open={open ? "" : undefined}>
      <button
        ref={btn}
        type="button"
        className="pick-btn"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={uid}
        aria-activedescendant={open ? `${uid}-${at}` : undefined}
        onClick={(ev) => {
          ev.preventDefault();
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={(ev) => {
          const last = options.length - 1;
          if (ev.key === "Escape" && open) {
            ev.preventDefault();
            setOpen(false);
          } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
            ev.preventDefault();
            if (!open) return show();
            setAt((i) => (ev.key === "ArrowDown" ? Math.min(last, i + 1) : Math.max(0, i - 1)));
          } else if (ev.key === "Home" || ev.key === "End") {
            if (!open) return;
            ev.preventDefault();
            setAt(ev.key === "Home" ? 0 : last);
          } else if ((ev.key === "Enter" || ev.key === " ") && open) {
            ev.preventDefault();
            choose(at);
          } else if (ev.key === "Tab") setOpen(false);
        }}
      >
        <span>{options[current]?.name}</span>
        <ChevronDown aria-hidden size={16} strokeWidth={2} className="pick-chev" />
      </button>
      <ul id={uid} role="listbox" aria-label={label} className="pick-list" tabIndex={-1}>
        {options.map((o, i) => (
          <li
            key={o.id}
            id={`${uid}-${i}`}
            role="option"
            aria-selected={o.id === value}
            data-active={open && i === at ? "" : undefined}
            style={{ "--d": i } as CSSProperties}
            onPointerEnter={() => setAt(i)}
            onPointerDown={(ev) => ev.preventDefault()}
            onClick={() => choose(i)}
          >
            <span>
              {o.name}
              {o.hint && <small>{o.hint}</small>}
            </span>
            {o.id === value && <Check aria-hidden size={15} strokeWidth={2.4} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
