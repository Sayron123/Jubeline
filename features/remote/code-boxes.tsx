"use client";

import { useState, type ChangeEvent, type ClipboardEvent, type MouseEvent, type SyntheticEvent } from "react";
import { CODE_LENGTH, parseCode, typedCode } from "./code";

const HALF = CODE_LENGTH / 2;
const LAST_BOX = CODE_LENGTH - 1;

type CaretRange = [start: number, end: number];

function caretMark(i: number, code: string, [start, end]: CaretRange): string | undefined {
  if (start !== end) return i >= start && i < end ? "on" : undefined;
  if (i === start) return code[i] ? "before" : "empty";
  const caretIsPastTheEnd = start === CODE_LENGTH;
  return i === LAST_BOX && caretIsPastTheEnd ? "after" : undefined;
}

function BoxesPicture({ code, selected }: { code: string; selected?: CaretRange | null }) {
  const box = (i: number) => (
    <i key={i} data-at={selected ? caretMark(i, code, selected) : undefined}>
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

export function CodeShown({ code }: { code: string }) {
  const spell = (part: string) => part.split("").join(" ");
  return (
    <p className="pair-code" role="img" aria-label={`Code: ${spell(code.slice(0, HALF))}, ${spell(code.slice(HALF))}`}>
      <BoxesPicture code={code} />
    </p>
  );
}

function caretAfterEdit(typed: string, caret: number, code: string, before: string): number {
  const rejected = code === before;
  if (rejected) return Math.max(0, caret - (typed.length - before.length));
  return typedCode(typed.slice(0, caret), code).length;
}

function boxAt(field: HTMLElement | null, x: number, y: number): number {
  return [...(field?.querySelectorAll("i") ?? [])].findIndex((box) => {
    const r = box.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}

type FieldProps = { id: string; value: string; onChange: (code: string) => void; describedBy: string };

export function CodeField({ id, value, onChange, describedBy }: FieldProps) {
  const [selected, setSelected] = useState<CaretRange | null>(null);
  const follow = ({ currentTarget: el }: SyntheticEvent<HTMLInputElement>) => setSelected([el.selectionStart ?? 0, el.selectionEnd ?? 0]);

  const put = (el: HTMLInputElement, code: string, at: number) => {
    // Written here and not by React, which would move the caret to the end.
    if (el.value !== code) el.value = code;
    el.setSelectionRange(at, at);
    setSelected([at, at]);
    onChange(code);
  };

  const type = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const at = el.selectionStart ?? el.value.length;
    const code = parseCode(el.value) ?? typedCode(el.value, value);
    if (code === el.value) return onChange(code);
    put(el, code, caretAfterEdit(el.value, at, code, value));
  };

  const moveCaretToTappedBox = (e: MouseEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return;
    const hit = boxAt(el.parentElement, e.clientX, e.clientY);
    const at = hit < 0 ? value.length : Math.min(hit + 1, value.length);
    el.setSelectionRange(at, at);
    setSelected([at, at]);
  };

  const replaceWithPastedCode = (e: ClipboardEvent<HTMLInputElement>) => {
    const code = parseCode(e.clipboardData.getData("text"));
    if (!code) return;
    e.preventDefault();
    put(e.currentTarget, code, code.length);
  };

  return (
    <div className="code-field">
      <BoxesPicture code={value} selected={selected} />
      <input
        id={id}
        value={value}
        onChange={type}
        onPaste={replaceWithPastedCode}
        onSelect={follow}
        onFocus={follow}
        onBlur={() => setSelected(null)}
        onClick={moveCaretToTappedBox}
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
