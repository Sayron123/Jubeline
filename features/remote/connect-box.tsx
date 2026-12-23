"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { canScan } from "./camera";
import { CodeField } from "./code-boxes";
import { parseCode } from "./code";
import { connect } from "./connect";
import { useScanner } from "./control";

/**
 * Connecting with a scanned or typed code. Its state lives above the form, because the first code makes a guest
 * session, and the page loads again for that.
 *
 * @param scanned - the code from the link that opened this page, or ""
 * @param done - called when the code worked
 */
export function useConnecting(scanned: string, done: () => void) {
  const [typed, setTyped] = useState({ over: "", text: "" });
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const scanner = useScanner(done);
  // What was typed counts until another code is scanned.
  const text = typed.over === scanned ? typed.text : scanned;
  const code = parseCode(text);
  const busy = sending || scanner.busy;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !code) return;
    setSending(true);
    setMsg("");
    const err = await connect(code);
    if (err) setMsg(err);
    else {
      setTyped({ over: "", text: "" });
      done();
    }
    setSending(false);
  };

  return {
    text,
    type: (next: string) => setTyped({ over: scanned, text: next }),
    ready: !!code,
    filled: !!scanned && scanned === code,
    msg,
    busy,
    sending,
    scanner,
    send,
  };
}

type Props = {
  title: string;
  /** Why the person is here again, if they were connected before. */
  note?: string;
  form: ReturnType<typeof useConnecting>;
  /** Other ways on, below the form. */
  children?: ReactNode;
};

/** The phone's way in: scan the PC's QR code or type its code. */
export default function ConnectBox({ title, note, form, children }: Props) {
  const { scanner } = form;
  return (
    <section className="side panel r-connect" aria-label={title}>
      <h2 className="r-h">{title}</h2>
      {note && <p className="notice" role="status">{note}</p>}
      {canScan() && (
        <button type="button" className="btn solid block" onClick={scanner.scan} disabled={form.busy}>
          {scanner.busy ? "Connecting…" : "Scan QR"}
        </button>
      )}
      {scanner.msg && <p className="notice" role="status">{scanner.msg}</p>}
      <form onSubmit={form.send} className="panel">
        <label htmlFor="code">Code from your PC</label>
        <CodeField id="code" value={form.text} onChange={form.type} describedBy="code-help" />
        <button type="submit" className="btn primary block" disabled={form.busy || !form.ready}>
          {form.sending ? "Connecting…" : "Connect"}
        </button>
        {form.msg && <p className="notice" role="status">{form.msg}</p>}
        <p id="code-help" className="hint">
          {form.filled
            ? "The code is filled in. Tap Connect to control that PC."
            : "On your PC, open the player, choose Account, then Connect a phone and Code. Type the 8 characters here. The dash is already there."}
        </p>
      </form>
      {children}
    </section>
  );
}
