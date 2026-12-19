"use client";

import { useEffect, useRef, useState } from "react";
import type { MascotState } from "@/lib/mascot";
import type { PuffAction, PuffContext, PuffResponse } from "@/lib/puffTypes";

type Msg = { id: number; from: "you" | "puff"; text: string };

const AI_KEY = "jubeline:puff:ai";

type Props = {
  getContext: () => PuffContext;
  onActions: (actions: PuffAction[]) => void;
  /** Puff's animation while chatting. null = back to the normal state. */
  onState: (s: MascotState | null) => void;
};

export default function PuffChat({ getContext, onActions, onState }: Props) {
  const [log, setLog] = useState<Msg[]>([{ id: 0, from: "puff", text: "Hi, I'm Puff. Ask for a song or a mood, or say next, pause, louder." }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [aiLeft, setAiLeft] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const idRef = useRef(1);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const speak = useRef<ReturnType<typeof setTimeout>>(undefined);
  const end = useRef<HTMLLIElement>(null);
  const stateCb = useRef(onState);
  stateCb.current = onState;

  useEffect(() => {
    try {
      setAiOn(localStorage.getItem(AI_KEY) !== "off");
    } catch {}
    return () => {
      clearTimeout(typing.current);
      clearTimeout(speak.current);
      stateCb.current(null);
    };
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [log]);

  const toggleAi = (on: boolean) => {
    setAiOn(on);
    try {
      localStorage.setItem(AI_KEY, on ? "on" : "off");
    } catch {}
  };

  const say = (from: Msg["from"], text: string) => setLog((l) => [...l.slice(-39), { id: idRef.current++, from, text }]);

  const animate = (s: MascotState, ms: number) => {
    clearTimeout(speak.current);
    stateCb.current(s);
    speak.current = setTimeout(() => stateCb.current(null), ms);
  };

  const onType = (v: string) => {
    setInput(v);
    clearTimeout(typing.current);
    if (!v.trim()) return stateCb.current(null);
    stateCb.current("listening");
    typing.current = setTimeout(() => stateCb.current(null), 2500);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = input.trim();
    if (!message || busy) return;
    clearTimeout(typing.current);
    clearTimeout(speak.current);
    setInput("");
    say("you", message);
    setBusy(true);
    stateCb.current("thinking");
    try {
      const res = await fetch("/api/puff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, ai: aiOn, context: getContext() }),
      });
      const body = (await res.json()) as PuffResponse;
      if (typeof body.aiRemaining === "number") setAiLeft(body.aiRemaining);
      setResting(Boolean(body.rest) && body.rest !== "off");
      say("puff", body.reply);
      if (body.actions?.length) onActions(body.actions);
      if (body.rest && body.rest !== "off" && body.rest !== "no_key" && !body.actions?.length) animate("resting", 3500);
      else animate("speaking", Math.min(6000, Math.max(1500, body.reply.length * 60)));
    } catch {
      say("puff", "I can't reach the server. Check your connection.");
      animate("resting", 3500);
    } finally {
      setBusy(false);
    }
  };

  const status = !aiOn ? "AI off. Simple commands only." : resting ? "Puff is resting. Simple commands still work." : aiLeft !== null ? `AI on · ${aiLeft} AI calls left today` : "AI on";

  return (
    <div className="panel chat">
      <ul className="chat-log" role="log" aria-live="polite" aria-label="Chat with Puff">
        {log.map((m) => (
          <li key={m.id} className={m.from === "you" ? "bubble you" : "bubble puff"}>
            {m.text}
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ul>

      <form onSubmit={send} className="row">
        <input
          value={input}
          onChange={(e) => onType(e.target.value)}
          onBlur={() => !busy && stateCb.current(null)}
          placeholder="Ask Puff: play something chill"
          aria-label="Message Puff"
          maxLength={300}
          autoComplete="off"
        />
        <button type="submit" className="btn solid" disabled={busy || !input.trim()}>
          {busy ? "…" : "Send"}
        </button>
      </form>

      <label className="chat-ai">
        <input type="checkbox" checked={aiOn} onChange={(e) => toggleAi(e.target.checked)} /> Use AI
      </label>
      <p className="hint" role="status">
        {status}
      </p>
      {aiOn && <p className="hint">With AI on, your message and the current song title go to Google Gemini. Don&apos;t type private info.</p>}
    </div>
  );
}
