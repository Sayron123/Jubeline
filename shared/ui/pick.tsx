"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

export type Option<T extends string> = { id: T; name: ReactNode; hint?: string; disabled?: boolean };

export type PickProps<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (id: T) => void;
  label: string;
  className?: string;
};

/** Typing pauses longer than this start a new search. */
const TYPE_MS = 600;

/**
 * The dropdown to use instead of a native select. The list exists only while it is open.
 *
 * Keys: arrows, Home, End, Enter, Space and Escape, plus typing the start of a name.
 * Do not put it inside a `<label>`: a click on an option would click the button again.
 * Typing only finds options whose `name` is a string.
 */
export function Pick<T extends string>({ value, options, onChange, label, className = "" }: PickProps<T>) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", time: 0 });
  const uid = useId();
  const current = Math.max(0, options.findIndex((o) => o.id === value));

  /** Runs when the list appears: brings it into the scrolling pane, with the chosen option in view. */
  const reveal = useCallback((el: HTMLUListElement) => {
    list.current = el;
    el.scrollIntoView({ block: "nearest" });
    const picked = el.querySelector<HTMLElement>("[data-active]");
    if (picked) el.scrollTop = picked.offsetTop - (el.clientHeight - picked.offsetHeight) / 2;
    return () => {
      list.current = null;
    };
  }, []);

  const show = (i = current) => {
    setAt(i);
    setOpen(true);
  };
  /** Moves the highlight by keyboard. The pointer sets it directly, so hovering never scrolls. */
  const go = (i: number) => {
    setAt(i);
    list.current?.children[i]?.scrollIntoView({ block: "nearest" });
  };
  const choose = (i: number) => {
    if (options[i].disabled) return;
    onChange(options[i].id);
    setOpen(false);
  };
  const search = (key: string) => {
    const now = Date.now();
    const text = (now - typed.current.time > TYPE_MS ? "" : typed.current.text) + key.toLowerCase();
    typed.current = { text, time: now };
    // One letter pressed again and again steps through the names that start with it.
    const same = [...text].every((c) => c === text[0]);
    const find = same ? text[0] : text;
    const from = open ? at : current;
    for (let n = same ? 1 : 0; n <= options.length; n++) {
      const i = (from + n) % options.length;
      const { name, disabled } = options[i];
      if (disabled || typeof name !== "string" || !name.toLowerCase().startsWith(find)) continue;
      return open ? go(i) : show(i);
    }
  };

  return (
    <div
      className={"pick " + className}
      data-open={open ? "" : undefined}
      onBlur={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={btn}
        type="button"
        className="pick-btn"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? uid : undefined}
        aria-activedescendant={open ? `${uid}-${at}` : undefined}
        onClick={(ev) => {
          ev.currentTarget.focus(); // Safari does not focus a clicked button, and closing relies on blur
          if (open) setOpen(false);
          else show();
        }}
        onKeyUp={(ev) => {
          if (ev.key === " ") ev.preventDefault(); // Firefox would click on release and undo the key press
        }}
        onKeyDown={(ev) => {
          const last = options.length - 1;
          const typing = Date.now() - typed.current.time <= TYPE_MS;
          if (ev.key === "Escape" && open) {
            ev.preventDefault();
            setOpen(false);
          } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
            ev.preventDefault();
            if (!open) return show();
            go(ev.key === "ArrowDown" ? Math.min(last, at + 1) : Math.max(0, at - 1));
          } else if (ev.key === "Home" || ev.key === "End") {
            if (!open) return;
            ev.preventDefault();
            go(ev.key === "Home" ? 0 : last);
          } else if (ev.key === "Enter" || (ev.key === " " && !typing)) {
            ev.preventDefault();
            if (open) choose(at);
            else show();
          } else if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
            ev.preventDefault();
            search(ev.key);
          }
        }}
      >
        <span>{options[current]?.name}</span>
        <ChevronDown aria-hidden size={16} strokeWidth={2} className="pick-chev" />
      </button>
      {open && (
        <ul
          ref={reveal}
          id={uid}
          role="listbox"
          aria-label={label}
          className="pick-list"
          tabIndex={-1}
          onMouseDown={(ev) => ev.preventDefault()} // keep focus on the button
        >
          {options.map((o, i) => (
            <li
              key={o.id}
              id={`${uid}-${i}`}
              role="option"
              aria-selected={o.id === value}
              aria-disabled={o.disabled || undefined}
              data-active={i === at ? "" : undefined}
              onPointerMove={() => setAt(i)}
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
      )}
    </div>
  );
}
