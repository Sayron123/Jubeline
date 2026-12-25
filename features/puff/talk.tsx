"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { AudioLines, Square } from "lucide-react";
import { Icn } from "@/shared/ui";
import { useCfg } from "@/features/settings/provider";
import { authHeaders } from "@/features/auth/headers";
import { api } from "@/shared/lib/site";
import { live } from "@/shared/lib/live";
import { MIC_BUSY, claimMic } from "@/shared/lib/mic";
import { liveSupported, openMic, openSpeaker } from "./audio";
import { LiveSession, readSearch, readTokenReply, type LiveState, type Sock } from "./live";
import type { Library } from "./mine";
import type { Draft, PuffAction, PuffContext } from "./types";

/**
 * Whether the server offers voice chat and some is left today (`left` is null with a personal key).
 * Loaded when a Talk button first shows, and again after each chat.
 */
const voice = live(async () => {
  try {
    const res = await api("/api/puff/live", { headers: await authHeaders(true) });
    const body = (await res.json()) as { on?: unknown; left?: unknown };
    return res.ok && body.on === true && (body.left === null || (typeof body.left === "number" && body.left > 0));
  } catch {
    return false;
  }
});

async function search(q: string) {
  try {
    const res = await api(`/api/search?q=${encodeURIComponent(q)}`, { headers: await authHeaders(false) });
    return readSearch(res.ok, await res.json());
  } catch {
    return { ok: false as const, reason: "upstream" };
  }
}

function release() {
  void authHeaders(true)
    .then((headers) => api("/api/puff/live", { method: "DELETE", headers, keepalive: true }))
    .catch(() => {});
}

type Props = {
  getContext: () => PuffContext;
  getLibrary?: (msg: string) => Library | undefined;
  onActions: (actions: PuffAction[]) => string | void;
  onDraft: (draft: Draft) => void;
  onText: (from: "you" | "puff", text: string) => void;
  /** Tells the chat the state, null once it ended, with a note when it ended for a reason. */
  onLive: (state: Exclude<LiveState, "ended"> | null, note?: string) => void;
  /** Music quieter, or back to the exact volume it had. Never saved, never moves the slider. */
  duck: (on: boolean) => void;
  disabled?: boolean;
};

/**
 * The Talk button for a live voice chat with Puff. It shows only when the server offers voice and the browser can do it.
 * Unmounting it (closing the chat, the mini player) ends the chat and releases the microphone.
 */
export default function Talk(props: Props) {
  const { disabled } = props;
  const { cfg } = useCfg();
  // A chat lasts minutes: read the latest callbacks, not the ones from the render that started it.
  const latest = useRef(props);
  latest.current = props;
  const on = useSyncExternalStore(voice.subscribe, voice.get, () => undefined);
  const [state, setState] = useState<LiveState | null>(null);
  const session = useRef<LiveSession | null>(null);
  // Stable, so React calls the cleanup only when the button leaves the page.
  const endOnLeave = useCallback(() => () => session.current?.stop(), []);

  if (!on || !liveSupported()) return null;
  const active = state !== null && state !== "ended";

  const start = () => {
    if (active || disabled) return;
    const free = claimMic();
    if (!free) return latest.current.onLive(null, MIC_BUSY);
    const away = "Voice chat ended: the app went to the background.";
    const hide = () => {
      if (document.hidden) s.stop(away);
    };
    // The desktop app says when its window is minimized, which may not set document.hidden.
    // It repeats on every resize and focus change; stop() runs once, so repeats do nothing.
    const minimized = (e: Event) => {
      if ((e as CustomEvent<unknown>).detail === true) s.stop(away);
    };
    const s = new LiveSession({
      speaker: openSpeaker,
      mic: (onChunk) => openMic(onChunk, cfg.mic || undefined),
      token: async () => {
        const res = await api("/api/puff/live", {
          method: "POST",
          headers: { "content-type": "application/json", ...(await authHeaders(true)) },
          body: JSON.stringify({ context: latest.current.getContext(), tone: cfg.tone, lang: cfg.lang }),
        });
        return readTokenReply(res.ok, await res.json().catch(() => null));
      },
      release,
      open: (url) => new WebSocket(url) as unknown as Sock,
      search,
      mine: () => latest.current.getLibrary?.(""),
      onActions: (a) => latest.current.onActions(a),
      onDraft: (d) => latest.current.onDraft(d),
      onText: (from, text) => latest.current.onText(from, text),
      onState: (st, note) => {
        setState(st);
        latest.current.onLive(st === "ended" ? null : st, note);
        if (st === "ended") {
          free();
          document.removeEventListener("visibilitychange", hide);
          window.removeEventListener("pagehide", hide);
          window.removeEventListener("jubeline-hidden", minimized);
          voice.refresh();
        }
      },
      duck: (v) => latest.current.duck(v),
      gate: 0.06 * Math.pow(0.1, cfg.sens / 60),
    });
    session.current = s;
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    window.addEventListener("jubeline-hidden", minimized);
    void s.start();
  };

  return (
    <span ref={endOnLeave} className="talk">
      {active ? (
        <button
          type="button"
          className="chat-btn talk-stop"
          onClick={() => session.current?.stop()}
          aria-label="Stop voice chat"
          title="Stop voice chat"
        >
          <Icn icon={Square} fill="currentColor" />
          <span>Stop</span>
        </button>
      ) : (
        <button
          type="button"
          className="chat-btn"
          onClick={start}
          disabled={disabled}
          aria-label="Talk with Puff"
          title="Talk with Puff (live voice)"
        >
          <Icn icon={AudioLines} />
        </button>
      )}
    </span>
  );
}
