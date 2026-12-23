"use client";

import { useState, type ChangeEvent, type MouseEvent, type SyntheticEvent } from "react";
import { CODE_LENGTH, parseCode, typedCode } from "./code";

const HALF = CODE_LENGTH / 2;

/** The selected part of the field. Start and end are the same where the caret is. */
type Marked = [start: number, end: number];

/** What to show on box `i`: part of the selection, or the caret before, after or in place of its character. */
function markOf(i: number, code: string, [start, end]: Marked): string | undefined {
  if (start !== end) return i >= start && i < end ? "on" : undefined;
  if (i === start) return code[i] ? "before" : "empty";
  // After the last character the caret has no box of its own.
  return i === CODE_LENGTH - 1 && start === CODE_LENGTH ? "after" : undefined;
}

/** A code in eight boxes with a fixed dash in the middle. Only a picture: whoever uses it gives the code to screen readers. */
function Boxes({ code, marked }: { code: string; marked?: Marked | null }) {
  const box = (i: number) => (
    <i key={i} data-at={marked ? markOf(i, code, marked) : undefined}>
      {code[i]}
    </i>
  );
  const half = (from: number) => <span>{Array.from({ length: HALF }, (_, i) => box(from + i))}</span>;
  return (
    <span className="code-boxes" aria-hidden="true">
      {half(0)}
      <b>-</b>
      {half(HALF)}
    </span>
  );
}

/** The code on the PC's screen. Read aloud one character at a time. */
export function CodeShown({ code }: { code: string }) {
  const spell = (part: string) => part.split("").join(" ");
  return (
    <p className="pair-code" role="img" aria-label={`Code: ${spell(code.slice(0, HALF))}, ${spell(code.slice(HALF))}`}>
      <Boxes code={code} />
    </p>
  );
}

type FieldProps = { id: string; value: string; onChange: (code: string) => void; describedBy: string };

/**
 * The boxes to type a code in. One see-through text field lies over them, so pasting, the keyboard and screen
 * readers work as in any other field. `value` holds only characters a code can have.
 */
export function CodeField({ id, value, onChange, describedBy }: FieldProps) {
  const [marked, setMarked] = useState<Marked | null>(null); // null while nobody is typing
  const follow = ({ currentTarget: el }: SyntheticEvent<HTMLInputElement>) => setMarked([el.selectionStart ?? 0, el.selectionEnd ?? 0]);

  const put = (el: HTMLInputElement, code: string, at: number) => {
    // Written here and not by React, which would move the caret to the end.
    if (el.value !== code) el.value = code;
    el.setSelectionRange(at, at);
    setMarked([at, at]);
    onChange(code);
  };

  const type = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const at = el.selectionStart ?? el.value.length;
    const code = parseCode(el.value) ?? typedCode(el.value, value);
    if (code === el.value) return onChange(code);
    // Nothing was added: the caret goes back to where it was. Otherwise it stays after what was typed.
    put(el, code, code === value ? Math.max(0, at - (el.value.length - value.length)) : typedCode(el.value.slice(0, at), code).length);
  };

  /** The text in the field doesn't line up with the boxes, so a tap goes to the box under the finger. */
  const tap = (e: MouseEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return;
    const boxes = [...(el.parentElement?.querySelectorAll("i") ?? [])];
    const hit = boxes.findIndex((box) => {
      const r = box.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    const at = hit < 0 ? value.length : Math.min(hit + 1, value.length);
    el.setSelectionRange(at, at);
    setMarked([at, at]);
  };

  return (
    <div className="code-field">
      <Boxes code={value} marked={marked} />
      <input
        id={id}
        value={value}
        onChange={type}
        onPaste={(e) => {
          const code = parseCode(e.clipboardData.getData("text"));
          if (!code) return;
          e.preventDefault(); // a whole code replaces what was typed so far
          put(e.currentTarget, code, code.length);
        }}
        onSelect={follow}
        onFocus={follow}
        onBlur={() => setMarked(null)}
        onClick={tap}
        aria-describedby={describedBy}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
      />
    </div>
  );
}
