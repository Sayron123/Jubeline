"use client";

import { useCallback, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { AudioWaveform } from "lucide-react";
import { authHeaders } from "@/features/auth/headers";
import { inApp } from "@/features/player/hooks/float";
import { BackStep } from "@/features/player/ui/back";
import { openPcm } from "@/features/puff/audio";
import { stopSpeaking } from "@/features/puff/local";
import type { SongActions } from "@/features/queue/row";
import { parseTrack } from "@/features/remote/protocol";
import { useCfg } from "@/features/settings/provider";
import { live } from "@/shared/lib/live";
import { claimMic } from "@/shared/lib/mic";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { MATCH_TEXT, makeHum, queryOf, readSongs, type Hum, type HumDeps, type Problem } from "./session";
import type { HumSong } from "./types";

/** Whether the server offers hum search. Asked when the Search page first shows, and again only after a failure. */
const offered = live<boolean | undefined>(async (last) => {
  if (last !== undefined) return last;
  try {
    const res = await api("/api/hum");
    return res.ok ? (await res.json()).on === true : undefined;
  } catch {
    return undefined;
  }
});

const canRecord = () =>
  typeof AudioContext !== "undefined" && typeof AudioWorkletNode !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

const TOLD = "jubeline:hum-told";
const OFFLINE: Problem = { text: "No connection.", tip: "Check your internet and try again." };
const AWAY: Problem = { text: "Hum search isn’t available right now.", tip: "Try again later." };

const message = (body: unknown, other: string) => {
  const text = (body as { message?: unknown } | null)?.message;
  return typeof text === "string" && text ? text.slice(0, 200) : other;
};

async function send(wav: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<HumSong[] | Problem> {
  // Only the sign-in goes along: this request needs none of the personal keys.
  const { authorization } = await authHeaders().catch((): Record<string, string> => ({}));
  let res: Response;
  try {
    res = await api("/api/hum", {
      method: "POST",
      headers: { "content-type": "audio/wav", ...(authorization && { authorization }) },
      body: wav,
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    return OFFLINE;
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) return body ? { text: message(body, AWAY.text) } : AWAY;
  return readSongs(body) ?? AWAY;
}

async function ask(path: string): Promise<{ status: number; track: Track | null; body: unknown }> {
  const res = await api(path, { headers: await authHeaders() });
  const body = (await res.json().catch(() => null)) as { results?: unknown } | null;
  const list = res.ok && Array.isArray(body?.results) ? body.results : [];
  return { status: res.status, track: list.map(parseTrack).find((t) => t !== null) ?? null, body };
}

/** A known video costs one cheap check. A search is limited per day, so it runs only for a song without one. */
async function find(song: HumSong): Promise<Track | Problem> {
  if (song.video) {
    const known = await ask(`/api/video?v=${song.video}`);
    if (known.track) return known.track;
    if (known.status !== 404) return { text: message(known.body, "Could not load the video.") };
  }
  const found = await ask(`/api/search?q=${encodeURIComponent(queryOf(song))}`);
  if (found.track) return found.track;
  return { text: found.status === 200 ? `YouTube has no video for “${song.title}”.` : message(found.body, "Search failed. Try again.") };
}

const nothing = () => null;

/** The hum search of one player. Call it once there; `hold`, `resume` and `notify` are read from the latest render. */
export function useHum(player: Pick<HumDeps, "hold" | "resume" | "notify">): Hum {
  const { cfg } = useCfg();
  const latest = useRef({ ...player, cfg });
  latest.current = { ...player, cfg };
  const [hum] = useState(() => {
    let told = false;
    return makeHum({
      mic: (onPcm) => {
        stopSpeaking();
        return openPcm(onPcm, { deviceId: latest.current.cfg.mic || undefined, filters: false });
      },
      claim: claimMic,
      gate: () => 0.06 * Math.pow(0.1, latest.current.cfg.sens / 60),
      send,
      find,
      hold: () => latest.current.hold(),
      resume: () => latest.current.resume(),
      notify: (text) => latest.current.notify(text),
      told: () => {
        try {
          return told || localStorage.getItem(TOLD) === "1";
        } catch {
          return told;
        }
      },
      tell: () => {
        told = true;
        try {
          localStorage.setItem(TOLD, "1");
        } catch {}
      },
    });
  });
  const watch = useCallback(() => {
    const shown = () => hum.seen(!document.hidden && inApp());
    const gone = () => hum.leave();
    // The desktop app says when its window is minimized, and the Android app when it floats. Neither has to set
    // document.hidden.
    const minimized = (ev: Event) => hum.seen((ev as CustomEvent<unknown>).detail !== true);
    document.addEventListener("visibilitychange", shown);
    window.addEventListener("pagehide", gone);
    window.addEventListener("jubeline-hidden", minimized);
    return () => {
      document.removeEventListener("visibilitychange", shown);
      window.removeEventListener("pagehide", gone);
      window.removeEventListener("jubeline-hidden", minimized);
      hum.dispose();
    };
  }, [hum]);
  useSyncExternalStore(watch, nothing, nothing);
  return hum;
}

const useHumState = (hum: Hum) => useSyncExternalStore(hum.subscribe, hum.get, hum.get);

/** The button beside Search. Not there while the server has no hum search, or the browser can't record. */
export function HumButton({ hum }: { hum: Hum }) {
  const on = useSyncExternalStore(offered.subscribe, offered.get, nothing);
  const { at } = useHumState(hum);
  if (!on || !canRecord()) return null;
  return (
    <button type="button" className="btn hum-btn" title="Hum a song" aria-label="Hum a song" aria-expanded={at !== "off"} onClick={hum.start}>
      <Icn icon={AudioWaveform} />
    </button>
  );
}

type PanelProps = {
  hum: Hum;
  /** False while Settings, a pop-up or the small player hides the Search page. Recording stops then. */
  open: boolean;
  songs: SongActions;
  /** Draws a song like the other search results. */
  row: (t: Track, note: string, songs: SongActions) => ReactNode;
  /** The rest of the Search page. It makes room while the panel is open. */
  children: ReactNode;
};

/** The hum search inside the Search page, so it never lies over the video. */
export function HumPanel({ hum, open, songs, row, children }: PanelProps) {
  const state = useHumState(hum);
  // Stable, so React calls the cleanup only when the page goes out of sight.
  const leave = useCallback(() => () => hum.leave(), [hum]);
  // A pressed button goes away with its step, and the focus would be lost.
  const keepFocus = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    if (document.activeElement === document.body) el.focus({ preventScroll: true });
    // On a short phone the buttons would be below the edge.
    el.scrollIntoView({ block: "nearest" });
  }, []);
  const meter = useCallback((el: HTMLElement | null) => {
    if (el) return hum.meter((level) => el.style.setProperty("--level", Math.min(1, Math.sqrt(level) * 1.8).toFixed(2)));
  }, [hum]);

  const close = () => {
    hum.cancel();
    document.querySelector<HTMLElement>(".hum-btn")?.focus({ preventScroll: true });
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    close();
  };

  const { at } = state;
  const recording = at === "opening" || at === "listening";
  const said =
    at === "opening"
      ? "Allow the microphone if you are asked."
      : at === "listening"
        ? "Hum, sing or whistle the melody"
        : at === "looking"
          ? "Looking for the song…"
          : at === "problem"
            ? [state.text, state.tip].filter(Boolean).join(" ")
            : at === "found"
              ? `${state.songs.length} ${state.songs.length === 1 ? "song" : "songs"} found.`
              : "";

  return (
    <>
      {open && <span ref={leave} hidden />}
      {/* Always there, so that every change is read out once. */}
      <p className="sr-only" role="status">
        {said}
      </p>
      {at === "off" ? (
        children
      ) : (
        <section className="hum" aria-label="Hum a song" onKeyDown={onKey}>
          {at !== "found" && <BackStep onBack={hum.cancel} />}
          {at === "ready" && (
            <div key="ready" ref={keepFocus} tabIndex={-1}>
              <h3>Hum a song</h3>
              <p>Hum, sing or whistle a melody for about 10 seconds. Music waits while the microphone is on.</p>
              <p className="hum-note">The recording is sent to ACRCloud, a music service, to find the song. Jubeline does not keep it.</p>
              <div className="row">
                <Btn className="solid" onClick={hum.agree}>
                  Start humming
                </Btn>
                <Btn onClick={close}>Not now</Btn>
              </div>
            </div>
          )}
          {(recording || at === "looking") && (
            // The same box for all three, so the focus and the circle stay where they are.
            <div key="busy" ref={keepFocus} tabIndex={-1}>
              <div className="hum-orb" data-at={at} ref={meter} aria-hidden="true">
                <i />
                <Icn icon={AudioWaveform} size={26} />
              </div>
              <h3 aria-hidden="true">{said}</h3>
              {recording && <p className="hum-time">{at === "listening" ? `${state.left} ${state.left === 1 ? "second" : "seconds"} left` : "\u00a0"}</p>}
              <div className="row">
                {recording && (
                  <Btn className="solid" onClick={hum.enough} disabled={at !== "listening" || !state.enough}>
                    Search now
                  </Btn>
                )}
                <Btn onClick={close}>Cancel</Btn>
              </div>
            </div>
          )}
          {at === "problem" && (
            <div key="problem" ref={keepFocus} tabIndex={-1}>
              <h3>{state.text}</h3>
              {state.tip && <p>{state.tip}</p>}
              <div className="row">
                <Btn className="solid" onClick={hum.start}>
                  Try again
                </Btn>
                <Btn onClick={close}>Close</Btn>
              </div>
            </div>
          )}
          {at === "found" && (
            <div key="found" className="hum-found" ref={keepFocus} tabIndex={-1}>
              <div className="row">
                <h3>Is it one of these?</h3>
                <Btn onClick={hum.start}>Hum again</Btn>
                <Btn onClick={close}>Close</Btn>
              </div>
              <ul className="list" aria-busy={state.picking >= 0}>
                {state.songs.map((s, i) => (
                  <li key={i}>
                    {row(
                      {
                        id: s.video ?? "",
                        title: s.title,
                        channel: s.artist,
                        thumb: s.video ? `https://i.ytimg.com/vi/${s.video}/mqdefault.jpg` : "/mascots/chill.webp",
                      },
                      state.picking === i ? "Finding it on YouTube…" : MATCH_TEXT[s.match],
                      {
                        ready: songs.ready && state.picking < 0,
                        start: () => void hum.pick(i, songs.start),
                        queue: () => void hum.pick(i, songs.queue),
                        save: () => void hum.pick(i, songs.save),
                      },
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </>
  );
}
