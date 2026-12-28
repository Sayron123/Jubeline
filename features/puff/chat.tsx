"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { Icn } from "@/shared/ui";
import { MascotArt } from "@/features/mas/mas";
import { useCfg } from "@/features/settings/provider";
import {
  askLocal,
  hearLocal,
  hearOnServer,
  localOk,
  readyVoice,
  shownError,
  speakReply,
  stopSpeaking,
} from "./local";
import type { Recording } from "./own";
import { voiceOff } from "./services";
import { authHeaders } from "@/features/auth/headers";
import { inLocalTime } from "@/shared/lib/quota";
import { api } from "@/shared/lib/site";
import { MIC_BUSY, claimMic } from "@/shared/lib/mic";
import type { MascotState } from "@/features/mas/prefs";
import PlaylistCard from "./card";
import { desktop } from "@/features/dev/bridge";
import { inApp } from "@/features/player/hooks/float";
import { usePhone } from "@/shared/hooks/phone";
import Talk from "./talk";
import { STATE_TEXT, type LiveState } from "./live";
import { ideasFor } from "./ideas";
import { wanted } from "./again";
import { readDraft } from "./tools";
import type { Library } from "./mine";
import type { Draft, PuffAction, PuffContext, PuffResponse } from "./types";

type Msg = { id: number; from: "you" | "puff"; text: string; draft?: Draft };

const NO_SERVER = "I can’t reach the server. Check your connection.";
const MAX_VOICE_MS = 60_000;
const VOICE_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

type Props = {
  getContext: () => PuffContext;
  /** The person's own songs, or nothing when the message is not about them. "" asks for all, for a voice chat. */
  getLibrary?: (msg: string) => Library | undefined;
  /** What the suggestions of an empty chat may talk about. */
  has?: { likes: boolean; next: boolean };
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
  getLibrary,
  has = { likes: false, next: false },
  onActions,
  mood,
  onState,
  onStarted,
  savePlaylist,
  open = true,
  duck,
}: Props) {
  const { cfg } = useCfg();
  const phone = usePhone();
  // Puff is the parent switch: with it off, AI replies are off too, whatever the saved choice is.
  const aiOn = cfg.puff && cfg.ai;
  const local = cfg.local && localOk();
  const micOff = local ? voiceOff(cfg) : "";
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
  const freeMic = useRef<(() => void) | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const idRef = useRef(1);
  const lastRequest = useRef<string | null>(null);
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
      freeMic.current?.();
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

  const inSight = useRef(false);
  const quietOnLeave = useCallback(() => {
    inSight.current = true;
    return () => {
      inSight.current = false;
      stopSpeaking();
    };
  }, []);

  const ask = async (shown: string) => {
    const message = wanted(shown, lastRequest.current);
    lastRequest.current = message;
    readyVoice(cfg);
    clearTimeout(typing.current);
    clearTimeout(speak.current);
    say("you", shown);
    setBusy(true);
    setReplying(true);
    stateCb.current("thinking");
    const mine = aiOn ? getLibrary?.(message) : undefined;
    try {
      const body: PuffResponse =
        aiOn && local
          ? await askLocal(cfg, message, getContext(), mine)
          : await (
              await api("/api/puff", {
                method: "POST",
                headers: { "content-type": "application/json", ...(await authHeaders(aiOn)) },
                body: JSON.stringify({ message, ai: aiOn, tone: cfg.tone, lang: cfg.lang, context: getContext(), mine }),
              })
            ).json();
      setResting(Boolean(body.rest) && body.rest !== "off");
      const text = inLocalTime(body.reply);
      say("puff", text);
      // The server checked the songs already. Check again here: this text came from the network.
      const draft = savePlaylist ? readDraft(body.playlist) : null;
      if (draft) say("puff", "", draft);
      if (inSight.current && !talking)
        void speakReply(cfg, text).catch(() => say("puff", "Speech playback failed. Check your voice settings."));
      else stopSpeaking();
      const note = body.actions?.length ? onActions(body.actions) : undefined;
      if (note) say("puff", note);
      if (body.rest && body.rest !== "off" && body.rest !== "no_key" && !body.actions?.length) animate("resting", 3500);
      else animate("speaking", Math.min(6000, Math.max(1500, body.reply.length * 60)));
    } catch (err) {
      stopSpeaking();
      say("puff", shownError(err, local ? "I had a short problem. Please try again." : NO_SERVER));
      animate("resting", 3500);
    } finally {
      // The reply or the error is already in the log, so the dots and the message swap in one render.
      setReplying(false);
      setBusy(false);
    }
  };

  const dictate = async (recording: Recording) => {
    setBusy(true);
    stateCb.current("thinking");
    try {
      const { heard, reply } = local
        ? { heard: await hearLocal(cfg, recording), reply: "" }
        : await hearOnServer(cfg, recording.blob);
      if (heard) {
        setInput((prev) => (prev ? prev + " " + heard : heard).slice(0, 300));
        setTimeout(() => field.current?.focus(), 0);
      } else say("puff", reply || "I couldn't make out the words. Try again.");
    } catch (err) {
      say("puff", shownError(err, NO_SERVER));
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
    await ask(msg);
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
    if (micOff) {
      say("puff", micOff);
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      say("puff", "This browser can't record audio.");
      return;
    }
    const free = claimMic();
    if (!free) {
      say("puff", MIC_BUSY);
      return;
    }
    freeMic.current = free;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: cfg.mic ? { deviceId: { exact: cfg.mic } } : true });
    } catch {
      free();
      say("puff", "I need microphone access to hear you.");
      return;
    }
    // In the Android app's floating window, or out of sight, the microphone never stays on.
    if (!inApp()) {
      stream.getTracks().forEach((t) => t.stop());
      return free();
    }
    const gone = (ev: Event) => !desktop() && (ev as CustomEvent<unknown>).detail === true && stopVoice();
    window.addEventListener("jubeline-hidden", gone);
    stopSpeaking();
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
      window.removeEventListener("jubeline-hidden", gone);
      clearInterval(meter);
      void audioCtx?.close();
      stream.getTracks().forEach((t) => t.stop());
      free();
      setRecording(false);
      stateCb.current(null);
      const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
      if (blob.size < 1500 || !talked) {
        say("puff", "I didn't hear anything. Tap the mic and speak, or raise mic sensitivity in Settings.");
        return;
      }
      await dictate({ blob, ms: performance.now() - began });
    };
    recorder.current = mr;
    mr.start();
    setRecording(true);
    stateCb.current("listening");
    stopTimer.current = setTimeout(stopVoice, MAX_VOICE_MS);
  };

  const onLive = (st: Exclude<LiveState, "ended"> | null, note?: string) => {
    if (st) stopSpeaking();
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
      {/* While the chat is empty this part scrolls, so the text field below it always stays in sight. */}
      <div className="chat-mid">
        {!started && cfg.mas.visible && (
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
        {!started && (
          <ul className="ideas" aria-label="Things to ask Puff">
            {ideasFor({ ai: aiOn, ...has }).map((idea) => (
              <li key={idea}>
                <button
                  type="button"
                  disabled={busy || recording}
                  onClick={() => {
                    // The buttons go away. On a phone the field would open the keyboard, over the answer.
                    if (!phone) field.current?.focus();
                    void ask(idea);
                  }}
                >
                  {idea}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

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
            disabled={busy || Boolean(talking)}
            aria-disabled={Boolean(micOff)}
            aria-pressed={recording}
            aria-label={recording ? "Stop recording" : "Speak to Puff"}
            title={micOff || (recording ? "Stop recording" : "Speak to Puff")}
          >
            <Icn icon={recording ? Square : Mic} fill={recording ? "currentColor" : "none"} />
          </button>
          {open && aiOn && !local && duck && (
            <Talk
              getContext={getContext}
              getLibrary={getLibrary}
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
