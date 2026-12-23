"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { Icn } from "@/shared/ui";
import { MascotArt } from "@/features/mas/mas";
import { useCfg } from "@/features/settings/provider";
import { askLocal, localOk, readyVoice, speakReply, stopSpeaking } from "./local";
import { authHeaders } from "@/features/auth/headers";
import { api } from "@/shared/lib/site";
import type { MascotState } from "@/features/mas/prefs";
import PlaylistCard from "./card";
import Talk from "./talk";
import { STATE_TEXT, type LiveState } from "./live";
import { readDraft } from "./tools";
import type { Draft, PuffAction, PuffContext, PuffResponse } from "./types";

type Msg = { id: number; from: "you" | "puff"; text: string; draft?: Draft };

const MAX_VOICE_MS = 60_000;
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
  /** Returns a note when Puff's reply says more than what happened, such as a song that was already queued. */
  onActions: (actions: PuffAction[]) => string | void;
  mood: MascotState;
  onState: (s: MascotState | null) => void;
  onStarted?: (started: boolean) => void;
  /** Saves a playlist Puff suggested, under a free name, and returns that name. */
  savePlaylist?: (draft: Draft) => string;
  /** False while the chat is out of sight. A voice chat ends then, and its Talk button goes away. */
  open?: boolean;
  /** Makes the music quieter during a voice chat, or puts back the volume it had. */
  duck?: (on: boolean) => void;
};

const LIVE_MOOD: Record<Exclude<LiveState, "ended">, MascotState> = {
  connecting: "thinking",
  listening: "listening",
  talking: "speaking",
};

export default function PuffChat({
  getContext,
  onActions,
  mood,
  onState,
  onStarted,
  savePlaylist,
  open = true,
  duck,
}: Props) {
  const { cfg } = useCfg();
  // Puff is the parent switch: with it off, AI replies are off too, whatever the saved choice is.
  const aiOn = cfg.puff && cfg.ai;
  const local = cfg.local && localOk();
  const [log, setLog] = useState<Msg[]>([
    { id: 0, from: "puff", text: "Hi, I'm Puff. Ask for a song or a mood, or say next, pause, louder." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // True only while Puff works on a reply. Dictation sets `busy` too, but it fills the field and has no reply to wait for.
  const [replying, setReplying] = useState(false);
  const [resting, setResting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [talking, setTalking] = useState<Exclude<LiveState, "ended"> | null>(null);
  // Anything past the greeting makes room for the log: a typed message, or a voice chat and what it left.
  const started = log.length > 1 || talking !== null;
  const recorder = useRef<MediaRecorder | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const idRef = useRef(1);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const speak = useRef<ReturnType<typeof setTimeout>>(undefined);
  const end = useRef<HTMLLIElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const startedCb = useRef(onStarted);
  startedCb.current = onStarted;
  const stateCb = useRef(onState);
  stateCb.current = onState;

  useEffect(() => {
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
  }, [log, replying]);

  useEffect(() => {
    startedCb.current?.(started);
  }, [started]);

  const say = (from: Msg["from"], text: string, draft?: Draft) => {
    const id = idRef.current++;
    setLog((l) => [...l.slice(-39), { id, from, text, ...(draft ? { draft } : {}) }]);
    return id;
  };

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

  /** Set while the chat is in sight. Puff goes quiet when it closes or Puff is turned off, also for a reply on its way. */
  const inSight = useRef(false);
  const quietOnLeave = useCallback(() => {
    inSight.current = true;
    return () => {
      inSight.current = false;
      stopSpeaking();
    };
  }, []);

  const ask = async (payload: { message: string }, shown: string) => {
    readyVoice(cfg);
    clearTimeout(typing.current);
    clearTimeout(speak.current);
    say("you", shown);
    setBusy(true);
    setReplying(true);
    stateCb.current("thinking");
    try {
      const body: PuffResponse =
        aiOn && local && payload.message
          ? await askLocal(cfg, payload.message, getContext())
          : await (
              await api("/api/puff", {
                method: "POST",
                headers: { "content-type": "application/json", ...(await authHeaders(aiOn)) },
                body: JSON.stringify({ ...payload, ai: aiOn, tone: cfg.tone, lang: cfg.lang, context: getContext() }),
              })
            ).json();
      setResting(Boolean(body.rest) && body.rest !== "off");
      say("puff", body.reply);
      // The server checked the songs already. Check again here: this text came from the network.
      const draft = savePlaylist ? readDraft(body.playlist) : null;
      if (draft) say("puff", "", draft);
      if (inSight.current && !talking)
        void speakReply(cfg, body.reply).catch(() => say("puff", "Speech playback failed. Check your voice settings."));
      else stopSpeaking();
      const note = body.actions?.length ? onActions(body.actions) : undefined;
      if (note) say("puff", note);
      if (body.rest && body.rest !== "off" && body.rest !== "no_key" && !body.actions?.length) animate("resting", 3500);
      else animate("speaking", Math.min(6000, Math.max(1500, body.reply.length * 60)));
    } catch (err) {
      stopSpeaking();
      say(
        "puff",
        err instanceof Error && (err.message === "Personal API keys require HTTPS." || err.message.startsWith("Add your"))
          ? err.message
          : local
            ? "I can’t reach the local model. Check its address and connection in Settings."
            : "I can’t reach the server. Check your connection.",
      );
      animate("resting", 3500);
    } finally {
      // The reply or the error is already in the log, so the dots and the message swap in one render.
      setReplying(false);
      setBusy(false);
    }
  };

  const dictate = async (audio: { mime: string; data: string }) => {
    setBusy(true);
    stateCb.current("thinking");
    try {
      const res = await api("/api/puff", {
        method: "POST",
        headers: { "content-type": "application/json", ...(await authHeaders(aiOn)) },
        body: JSON.stringify({ audio, transcribe: true, ai: aiOn, lang: cfg.lang }),
      });
      const body: PuffResponse = await res.json();
      if (body.heard) {
        setInput((prev) => (prev ? prev + " " + body.heard : (body.heard as string)).slice(0, 300));
        setTimeout(() => field.current?.focus(), 0);
      } else say("puff", body.reply || "I couldn't make out the words. Try again.");
    } catch (err) {
      say(
        "puff",
        err instanceof Error && err.message === "Personal API keys require HTTPS."
          ? err.message
          : "I can’t reach the server. Check your connection.",
      );
    } finally {
      setBusy(false);
      stateCb.current(null);
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || busy) return;
    setInput("");
    // The button goes away with the text. Keep the cursor in the field so typing can go on.
    field.current?.focus();
    await ask({ message: msg }, msg);
  };

  const stopVoice = () => {
    clearTimeout(stopTimer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  const startVoice = async () => {
    if (busy || recording) return;
    if (!aiOn) {
      say("puff", "Turn on AI in Settings to use your voice.");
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
    stopSpeaking(); // or the recording would hear Puff
    const type = VOICE_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const gate = 0.06 * Math.pow(0.1, cfg.sens / 60);
    let talked = false;
    let quiet = performance.now();
    const began = quiet;
    let meter: ReturnType<typeof setInterval> | undefined;
    let audioCtx: AudioContext | undefined;
    try {
      audioCtx = new AudioContext();
      const node = audioCtx.createAnalyser();
      node.fftSize = 1024;
      audioCtx.createMediaStreamSource(stream).connect(node);
      const wave = new Uint8Array(node.fftSize);
      meter = setInterval(() => {
        node.getByteTimeDomainData(wave);
        let sum = 0;
        for (const v of wave) sum += ((v - 128) / 128) ** 2;
        const now = performance.now();
        if (Math.sqrt(sum / wave.length) > gate) {
          talked = true;
          quiet = now;
        } else if ((talked && now - quiet > 2200) || (!talked && now - began > 6000)) stopVoice();
      }, 80);
    } catch {
      talked = true;
    }
    const mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
    const chunks: Blob[] = [];
    mr.ondataavailable = (ev) => ev.data.size > 0 && chunks.push(ev.data);
    mr.onstop = async () => {
      clearInterval(meter);
      void audioCtx?.close();
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      stateCb.current(null);
      const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
      if (blob.size < 1500 || !talked) {
        say("puff", "I didn't hear anything. Tap the mic and speak, or raise mic sensitivity in Settings.");
        return;
      }
      try {
        await dictate({ mime: blob.type, data: await toBase64(blob) });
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

  const onLive = (st: Exclude<LiveState, "ended"> | null, note?: string) => {
    if (st) stopSpeaking(); // The live chat has a voice of its own.
    setTalking(st);
    clearTimeout(speak.current);
    stateCb.current(st ? LIVE_MOOD[st] : null);
    if (!st) say("puff", note ?? "Voice chat ended.");
  };

  const warn =
    local && aiOn
      ? ""
      : !aiOn
        ? "AI is off in Settings. Simple commands only."
        : resting
          ? "Puff is resting. Simple commands still work."
          : "";

  return (
    <div className={started ? "chat" : "chat empty"}>
      {!started && (
        <div className="chat-hero" aria-hidden="true">
          <MascotArt state={mood} />
        </div>
      )}
      <ul className="chat-log" role="log" aria-live="polite" aria-label="Chat with Puff">
        {log.map((m) => (
          <li key={m.id} className={m.from === "you" ? "bubble you" : m.draft ? "bubble puff card" : "bubble puff"}>
            {m.draft && savePlaylist ? <PlaylistCard draft={m.draft} onSave={savePlaylist} /> : m.text}
          </li>
        ))}
        {replying && (
          // Announced once, when it is added. Removing it says nothing, and the reply that takes its place is read as new text.
          <li className="bubble puff typing">
            <span className="sr-only">Puff is replying</span>
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </li>
        )}
        <li ref={end} aria-hidden="true" />
      </ul>

      {warn && (
        <p className="hint" role="status">
          {warn}
        </p>
      )}
      {/* Each change of state is read out once. How it ended goes into the log. */}
      <p className={talking ? "hint talk-status" : "sr-only"} role="status">
        {talking ? STATE_TEXT[talking] : ""}
      </p>

      {open && cfg.puff && <span ref={quietOnLeave} hidden />}
      <form onSubmit={send} className="chat-form">
        <input
          ref={field}
          value={input}
          onChange={(e) => onType(e.target.value)}
          onBlur={() => !busy && !recording && stateCb.current(null)}
          placeholder={
            recording
              ? "Listening… tap the square to stop"
              : busy && !replying
                ? "Writing down what you said…"
                : "Ask Puff: play something chill"
          }
          aria-label="Message Puff"
          maxLength={300}
          autoComplete="off"
        />
        {/* Buttons sit in this row, so a later one (such as a talk button) fits beside the microphone. */}
        <div className="chat-tools">
          <button
            type="button"
            className={recording ? "chat-btn rec" : "chat-btn"}
            onClick={recording ? stopVoice : startVoice}
            disabled={busy || local || Boolean(talking)}
            aria-pressed={recording}
            aria-label={recording ? "Stop recording" : "Speak to Puff"}
            title={recording ? "Stop recording" : "Speak to Puff"}
          >
            <Icn icon={recording ? Square : Mic} fill={recording ? "currentColor" : "none"} />
          </button>
          {open && aiOn && !local && duck && (
            <Talk
              getContext={getContext}
              onActions={onActions}
              onDraft={(d) => savePlaylist && say("puff", "", d)}
              onText={(from, text) => say(from, text)}
              onLive={onLive}
              duck={duck}
              disabled={recording || busy}
            />
          )}
          {input.trim() && !recording && (
            <button type="submit" className="chat-btn send" disabled={busy} aria-label="Send" title="Send">
              <Icn icon={ArrowUp} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
