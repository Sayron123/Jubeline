"use client";

import { useEffect, useRef, useState } from "react";
import { useCfg } from "@/features/settings/provider";
import { askLocal, localOk, speakReply } from "./local";
import { authHeaders } from "@/features/auth/headers";
import type { MascotState } from "@/features/mas/prefs";
import type { PuffAction, PuffContext, PuffResponse } from "./types";

type Msg = { id: number; from: "you" | "puff"; text: string };

const AI_KEY = "jubeline:puff:ai";
const MAX_VOICE_MS = 8000;
const VOICE_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

type Props = {
  getContext: () => PuffContext;
  onActions: (actions: PuffAction[]) => void;

  onState: (s: MascotState | null) => void;
};

export default function PuffChat({ getContext, onActions, onState }: Props) {
  const { cfg } = useCfg();
  const local = cfg.local && localOk();
  const [log, setLog] = useState<Msg[]>([
    { id: 0, from: "puff", text: "Hi, I'm Puff. Ask for a song or a mood, or say next, pause, louder." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [aiLeft, setAiLeft] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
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
      clearTimeout(stopTimer.current);
      if (recorder.current?.state === "recording") {
        recorder.current.onstop = null;
        recorder.current.stop();
        recorder.current.stream.getTracks().forEach((track) => track.stop());
      }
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

  const say = (from: Msg["from"], text: string) =>
    setLog((l) => [...l.slice(-39), { id: idRef.current++, from, text }]);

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

  const ask = async (payload: { message?: string; audio?: { mime: string; data: string } }, shown: string) => {
    clearTimeout(typing.current);
    clearTimeout(speak.current);
    say("you", shown);
    setBusy(true);
    stateCb.current("thinking");
    try {
      const body: PuffResponse =
        aiOn && local && payload.message
          ? await askLocal(cfg, payload.message, getContext())
          : await (
              await fetch("/api/puff", {
                redirect: "error",
                method: "POST",
                headers: { "content-type": "application/json", ...(await authHeaders(aiOn)) },
                body: JSON.stringify({ ...payload, ai: aiOn, tone: cfg.tone, lang: cfg.lang, context: getContext() }),
              })
            ).json();
      setAiLeft(body.aiRemaining ?? null);
      setResting(Boolean(body.rest) && body.rest !== "off");
      say("puff", body.reply);
      void speakReply(cfg, body.reply).catch(() => say("puff", "Speech playback failed. Check your voice settings."));
      if (body.actions?.length) onActions(body.actions);
      if (body.rest && body.rest !== "off" && body.rest !== "no_key" && !body.actions?.length) animate("resting", 3500);
      else animate("speaking", Math.min(6000, Math.max(1500, body.reply.length * 60)));
    } catch (err) {
      say(
        "puff",
        err instanceof Error && err.message === "Personal API keys require HTTPS."
          ? err.message
          : local
            ? "I can’t reach the local model. Check its address and connection in Settings."
            : "I can’t reach the server. Check your connection.",
      );
      animate("resting", 3500);
    } finally {
      setBusy(false);
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || busy) return;
    setInput("");
    await ask({ message: msg }, msg);
  };

  const stopVoice = () => {
    clearTimeout(stopTimer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  const startVoice = async () => {
    if (busy || recording) return;
    if (!aiOn) {
      say("puff", "Turn on AI to use your voice.");
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      say("puff", "This browser can't record audio.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: cfg.mic ? { deviceId: { exact: cfg.mic } } : true });
    } catch {
      say("puff", "I need microphone access to hear you.");
      return;
    }
    const type = VOICE_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
    const chunks: Blob[] = [];
    mr.ondataavailable = (ev) => ev.data.size > 0 && chunks.push(ev.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      stateCb.current(null);
      const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
      if (blob.size < 1500) {
        say("puff", "I didn't hear anything. Tap the mic and speak.");
        return;
      }
      try {
        await ask({ audio: { mime: blob.type, data: await toBase64(blob) } }, "🎤 (voice message)");
      } catch {
        say("puff", "I couldn't read the recording.");
      }
    };
    recorder.current = mr;
    mr.start();
    setRecording(true);
    stateCb.current("listening");
    stopTimer.current = setTimeout(stopVoice, MAX_VOICE_MS);
  };

  const status =
    local && aiOn
      ? "Local model · text only"
      : !aiOn
        ? "AI off. Simple commands only."
        : resting
          ? "Puff is resting. Simple commands still work."
          : aiLeft !== null
            ? `AI on · ${aiLeft} AI calls left today`
            : "AI on";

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
        <button
          type="button"
          className={recording ? "btn solid" : "btn"}
          onClick={recording ? stopVoice : startVoice}
          disabled={busy || local}
          aria-pressed={recording}
          aria-label={recording ? "Stop recording" : "Speak to Puff"}
          title="Speak to Puff"
        >
          {recording ? "Stop" : "🎤"}
        </button>
        <button type="submit" className="btn solid" disabled={busy || recording || !input.trim()}>
          {busy ? "…" : "Send"}
        </button>
      </form>

      <label className="chat-ai">
        <input type="checkbox" checked={aiOn} onChange={(e) => toggleAi(e.target.checked)} /> Use AI
      </label>
      <p className="hint" role="status">
        {status}
      </p>
      {aiOn && (
        <p className="hint">
          {local
            ? "Your model receives text and player context. Song searches use YouTube."
            : "Gemini may receive your message or up to 8 seconds of audio and player context."}{" "}
          <a href="/privacy">Privacy</a>
        </p>
      )}
    </div>
  );
}
