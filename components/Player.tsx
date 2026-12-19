"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fmtTime } from "@/lib/format";
import { applyVolume, insertNext } from "@/lib/puffActions";
import type { PuffAction, PuffContext } from "@/lib/puffTypes";
import { move, nextIndex, prevIndex, removeAt } from "@/lib/queue";
import { EMPTY, load, save } from "@/lib/storage";
import type { Playlist, RepeatMode, Track } from "@/lib/types";
import type { MascotState } from "@/lib/mascot";
import { parsePlaylistId, parseVideoId } from "@/lib/youtube";
import Mascot from "./Mascot";
import PuffChat from "./PuffChat";
import { YT_STATE, loadYouTubeApi, type YTPlayer } from "./youtube-api";

type Tab = "search" | "queue" | "playlists" | "puff";
type Found = { tracks: Track[]; kind: "search" | "playlist" | "video" };

// Error codes where the embed cannot play this video: skip it.
const SKIP_ERRORS = [2, 5, 100, 101, 150];

export default function Player() {
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const loadedId = useRef<string | null>(null);
  const history = useRef<number[]>([]);

  const [ready, setReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [queue, setQueue] = useState<Track[]>(EMPTY.queue);
  const [current, setCurrent] = useState(EMPTY.current);
  const [shuffle, setShuffle] = useState(EMPTY.shuffle);
  const [repeat, setRepeat] = useState<RepeatMode>(EMPTY.repeat);
  const [volume, setVolume] = useState(EMPTY.volume);
  const [playlists, setPlaylists] = useState<Playlist[]>(EMPTY.playlists);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seeking, setSeeking] = useState<number | null>(null);

  const [tab, setTab] = useState<Tab>("search");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [plName, setPlName] = useState("");
  const [chatState, setChatState] = useState<MascotState | null>(null);

  // Latest values for callbacks fired by the YouTube player.
  const live = useRef({ queue, current, shuffle, repeat, volume });
  live.current = { queue, current, shuffle, repeat, volume };

  // ---- load and save -------------------------------------------------------
  useEffect(() => {
    const s = load();
    setQueue(s.queue);
    setCurrent(s.current);
    setShuffle(s.shuffle);
    setRepeat(s.repeat);
    setVolume(s.volume);
    setPlaylists(s.playlists);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save({ queue, current, volume, shuffle, repeat, playlists });
  }, [hydrated, queue, current, volume, shuffle, repeat, playlists]);

  // ---- playback ------------------------------------------------------------
  const playIndex = useCallback((i: number, list?: Track[], remember = true) => {
    const q = list ?? live.current.queue;
    const track = q[i];
    const p = playerRef.current;
    if (!track || !p) return;
    if (remember && live.current.current >= 0 && !list) {
      history.current = [...history.current.slice(-49), live.current.current];
    }
    if (list) history.current = [];
    setCurrent(i);
    setNotice("");
    loadedId.current = track.id;
    p.loadVideoById(track.id);
  }, []);

  const goNext = useCallback(
    (auto = false) => {
      const { queue: q, current: c, shuffle: sh, repeat: rp } = live.current;
      const n = nextIndex({ length: q.length, index: c, shuffle: sh, repeat: auto ? rp : rp === "one" ? "all" : rp });
      if (n === null) {
        setPlaying(false);
        return;
      }
      playIndex(n);
    },
    [playIndex],
  );

  const goPrev = useCallback(() => {
    const p = playerRef.current;
    if (p && p.getCurrentTime() > 3) {
      p.seekTo(0, true);
      return;
    }
    const { queue: q, current: c } = live.current;
    const r = prevIndex(history.current, q.length, c);
    if (!r) return;
    history.current = r.history;
    playIndex(r.index, undefined, false);
  }, [playIndex]);

  // Create the YouTube player once.
  useEffect(() => {
    let cancelled = false;
    let created: YTPlayer | null = null;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !stageRef.current) return;
        const holder = document.createElement("div");
        stageRef.current.appendChild(holder);
        created = new YT.Player(holder, {
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, controls: 0, origin: window.location.origin },
          events: {
            onReady: () => {
              playerRef.current = created;
              setReady(true);
            },
            onStateChange: (e) => {
              if (e.data === YT_STATE.PLAYING) setPlaying(true);
              else if (e.data === YT_STATE.PAUSED) setPlaying(false);
              else if (e.data === YT_STATE.ENDED) {
                setPlaying(false);
                goNext(true);
              }
            },
            onError: (e) => {
              if (!SKIP_ERRORS.includes(e.data)) return;
              const t = live.current.queue[live.current.current];
              goNext(true);
              setNotice(`Skipped "${t?.title ?? "a video"}": it can't be played here.`);
            },
          },
        });
      })
      .catch((err: Error) => setNotice(err.message));
    return () => {
      cancelled = true;
      created?.destroy();
      playerRef.current = null;
    };
  }, [goNext]);

  // Apply saved volume once the player is ready, and on change.
  useEffect(() => {
    if (ready) playerRef.current?.setVolume(volume);
  }, [ready, volume]);

  // Progress updates while playing.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      setTime(p.getCurrentTime());
      setDuration(p.getDuration());
    }, 500);
    return () => clearInterval(t);
  }, [playing]);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    const track = live.current.queue[live.current.current];
    if (!track) {
      if (live.current.queue.length > 0) playIndex(0);
      return;
    }
    if (loadedId.current !== track.id) {
      playIndex(live.current.current, undefined, false);
      return;
    }
    if (p.getPlayerState() === YT_STATE.PLAYING) p.pauseVideo();
    else p.playVideo();
  };

  const resume = () => {
    const p = playerRef.current;
    const t = live.current.queue[live.current.current];
    if (!p || !t) {
      if (p && live.current.queue.length > 0) playIndex(0);
      return;
    }
    if (loadedId.current !== t.id) playIndex(live.current.current, undefined, false);
    else p.playVideo();
  };

  const commitSeek = () => {
    if (seeking !== null) {
      playerRef.current?.seekTo(seeking, true);
      setTime(seeking);
    }
    setSeeking(null);
  };

  // ---- queue ---------------------------------------------------------------
  const playNow = (t: Track) => {
    const { queue: q, current: c } = live.current;
    const { queue: next, index: at } = insertNext(q, c, t);
    // Update the ref now too, so several Puff actions in a row see each other.
    live.current = { ...live.current, queue: next, current: at };
    setQueue(next);
    if (c >= 0) history.current = [...history.current.slice(-49), c];
    setCurrent(at);
    setNotice("");
    loadedId.current = t.id;
    playerRef.current?.loadVideoById(t.id);
  };

  const addToQueue = (tracks: Track[]) => {
    setQueue((q) => [...q, ...tracks]);
    setNotice(tracks.length === 1 ? "Added to queue." : `Added ${tracks.length} songs to queue.`);
  };

  const playAll = (tracks: Track[]) => {
    if (tracks.length === 0) return;
    setQueue(tracks);
    playIndex(0, tracks);
    setTab("queue");
  };

  const dropFromQueue = (i: number) => {
    const r = removeAt(queue, i, current);
    setQueue(r.list);
    setCurrent(r.current);
    history.current = history.current.filter((h) => h !== i).map((h) => (h > i ? h - 1 : h));
    if (i === current) {
      if (r.list.length === 0) {
        playerRef.current?.pauseVideo();
        loadedId.current = null;
      } else if (r.current >= 0) {
        playIndex(r.current, r.list, false);
      }
    }
  };

  const shift = (i: number, to: number) => {
    const r = move(queue, i, to, current);
    setQueue(r.list);
    setCurrent(r.current);
    history.current = [];
  };

  const clearQueue = () => {
    setQueue([]);
    setCurrent(-1);
    history.current = [];
    loadedId.current = null;
    playerRef.current?.pauseVideo();
  };

  // ---- Puff ----------------------------------------------------------------
  const runActions = (actions: PuffAction[]) => {
    for (const a of actions) {
      if (a.type === "play") {
        playNow(a.track);
      } else if (a.type === "queue") {
        const { queue: q, current: c } = live.current;
        const next = a.position === "end" ? [...q, a.track] : insertNext(q, c, a.track).queue;
        live.current = { ...live.current, queue: next };
        setQueue(next);
      } else if (a.type === "volume") {
        const v = applyVolume(live.current.volume, a);
        live.current = { ...live.current, volume: v };
        setVolume(v);
      } else {
        switch (a.command) {
          case "pause":
            playerRef.current?.pauseVideo();
            break;
          case "resume":
            resume();
            break;
          case "next":
            goNext();
            break;
          case "previous":
            goPrev();
            break;
          case "shuffle_on":
          case "shuffle_off":
            setShuffle(a.command === "shuffle_on");
            break;
          case "repeat_off":
            setRepeat("off");
            break;
          case "repeat_all":
            setRepeat("all");
            break;
          case "repeat_one":
            setRepeat("one");
            break;
          case "clear_queue":
            clearQueue();
            break;
        }
      }
    }
  };

  const puffContext = (): PuffContext => {
    const t = live.current.queue[live.current.current];
    return {
      playing,
      title: t?.title ?? "",
      channel: t?.channel ?? "",
      queueLength: live.current.queue.length,
      volume: live.current.volume,
      shuffle: live.current.shuffle,
      repeat: live.current.repeat,
    };
  };

  // ---- search --------------------------------------------------------------
  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || busy) return;
    const list = parsePlaylistId(q);
    const vid = list ? null : parseVideoId(q);
    const url = list
      ? `/api/playlist?list=${encodeURIComponent(list)}`
      : vid
        ? `/api/video?v=${encodeURIComponent(vid)}`
        : `/api/search?q=${encodeURIComponent(q)}`;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(url);
      const body = await res.json();
      if (typeof body.remaining === "number") setRemaining(body.remaining);
      if (!res.ok) {
        setFound(null);
        setNotice(body.message ?? "Something went wrong.");
        return;
      }
      const tracks: Track[] = body.results;
      setFound({ tracks, kind: list ? "playlist" : vid ? "video" : "search" });
      if (tracks.length === 0) setNotice("No songs found.");
    } catch {
      setNotice("You look offline. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // ---- playlists -----------------------------------------------------------
  const saveQueueAs = (e: React.FormEvent) => {
    e.preventDefault();
    const name = plName.trim();
    if (!name || queue.length === 0) return;
    setPlaylists((p) => [...p, { id: crypto.randomUUID(), name, tracks: queue }]);
    setPlName("");
    setNotice(`Saved "${name}".`);
  };

  const appendQueueTo = (id: string) =>
    setPlaylists((all) =>
      all.map((p) => {
        if (p.id !== id) return p;
        const have = new Set(p.tracks.map((t) => t.id));
        return { ...p, tracks: [...p.tracks, ...queue.filter((t) => !have.has(t.id))] };
      }),
    );

  const dropFromPlaylist = (id: string, trackIndex: number) =>
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, tracks: p.tracks.filter((_, i) => i !== trackIndex) } : p)));

  const deletePlaylist = (id: string) => setPlaylists((all) => all.filter((p) => p.id !== id));

  // ---- view ----------------------------------------------------------------
  const track = current >= 0 ? queue[current] : undefined;
  const shownTime = seeking ?? time;

  return (
    <main className="app">
      <Mascot state={chatState ?? (playing ? "listening" : "idle")} />
      <header className="top">
        <h1>Jubeline</h1>
        <p>Music remote</p>
      </header>

      <div className="layout">
        <section className="now" aria-label="Player">
          <div className="stage" ref={stageRef}>
            {!ready && <p className="stage-msg">Loading player…</p>}
          </div>

          <div className="meta">
            <strong className="title">{track?.title ?? "Nothing playing"}</strong>
            <span className="chan">{track?.channel ?? "Search for a song to start"}</span>
          </div>

          <div className="seek">
            <span>{fmtTime(shownTime)}</span>
            <input
              type="range"
              aria-label="Seek"
              min={0}
              max={Math.max(1, Math.floor(duration))}
              value={Math.min(Math.floor(shownTime), Math.max(1, Math.floor(duration)))}
              onChange={(e) => setSeeking(Number(e.target.value))}
              onPointerUp={commitSeek}
              onKeyUp={commitSeek}
              onBlur={commitSeek}
              disabled={!track}
            />
            <span>{fmtTime(duration)}</span>
          </div>

          <div className="controls">
            <button
              type="button"
              className={shuffle ? "ico on" : "ico"}
              aria-pressed={shuffle}
              onClick={() => setShuffle((s) => !s)}
              title="Shuffle"
            >
              Shuffle
            </button>
            <button type="button" className="ico" onClick={goPrev} disabled={!track} aria-label="Previous">
              ⏮
            </button>
            <button type="button" className="play" onClick={togglePlay} disabled={!ready || queue.length === 0} aria-label={playing ? "Pause" : "Play"}>
              {playing ? "⏸" : "▶"}
            </button>
            <button type="button" className="ico" onClick={() => goNext()} disabled={queue.length === 0} aria-label="Next">
              ⏭
            </button>
            <button
              type="button"
              className={repeat !== "off" ? "ico on" : "ico"}
              onClick={() => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
              title="Repeat"
            >
              Repeat {repeat === "off" ? "off" : repeat === "all" ? "all" : "one"}
            </button>
          </div>

          <label className="vol">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
            />
          </label>
        </section>

        <section className="side" aria-label="Library">
          <div className="tabs" role="tablist">
            {(["search", "queue", "playlists", "puff"] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? "tab on" : "tab"}
                onClick={() => setTab(t)}
              >
                {t === "search" ? "Search" : t === "queue" ? `Queue (${queue.length})` : t === "puff" ? "Puff" : `Playlists (${playlists.length})`}
              </button>
            ))}
          </div>

          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}

          {/* Kept mounted so the chat survives switching tabs. */}
          <div hidden={tab !== "puff"}>
            <PuffChat getContext={puffContext} onActions={runActions} onState={setChatState} />
          </div>

          {tab === "search" && (
            <div className="panel">
              <form onSubmit={runSearch} className="row">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Song, artist, or paste a YouTube link"
                  aria-label="Search"
                  maxLength={200}
                />
                <button type="submit" className="btn solid" disabled={busy}>
                  {busy ? "…" : "Go"}
                </button>
              </form>
              {remaining !== null && <p className="hint">{remaining} searches left today</p>}

              {found && found.kind !== "search" && found.tracks.length > 0 && (
                <div className="row">
                  <button type="button" className="btn solid" onClick={() => playAll(found.tracks)}>
                    Play all ({found.tracks.length})
                  </button>
                  <button type="button" className="btn" onClick={() => addToQueue(found.tracks)}>
                    Add all
                  </button>
                </div>
              )}

              <ul className="list">
                {found?.tracks.map((t, i) => (
                  <li key={`${t.id}-${i}`}>
                    <TrackRow t={t}>
                      <button type="button" className="btn solid" onClick={() => playNow(t)} disabled={!ready}>
                        Play
                      </button>
                      <button type="button" className="btn" onClick={() => addToQueue([t])}>
                        Add
                      </button>
                    </TrackRow>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "queue" && (
            <div className="panel">
              {queue.length === 0 ? (
                <p className="hint">The queue is empty.</p>
              ) : (
                <>
                  <div className="row">
                    <button type="button" className="btn" onClick={clearQueue}>
                      Clear queue
                    </button>
                  </div>
                  <ul className="list">
                    {queue.map((t, i) => (
                      <li key={`${t.id}-${i}`} className={i === current ? "cur" : ""}>
                        <TrackRow t={t}>
                          <button type="button" className="btn" onClick={() => playIndex(i)} disabled={!ready} aria-label={`Play ${t.title}`}>
                            Play
                          </button>
                          <button type="button" className="btn sq" onClick={() => shift(i, i - 1)} disabled={i === 0} aria-label="Move up">
                            ↑
                          </button>
                          <button type="button" className="btn sq" onClick={() => shift(i, i + 1)} disabled={i === queue.length - 1} aria-label="Move down">
                            ↓
                          </button>
                          <button type="button" className="btn sq" onClick={() => dropFromQueue(i)} aria-label="Remove">
                            ✕
                          </button>
                        </TrackRow>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {tab === "playlists" && (
            <div className="panel">
              <form onSubmit={saveQueueAs} className="row">
                <input
                  value={plName}
                  onChange={(e) => setPlName(e.target.value)}
                  placeholder="Save the queue as…"
                  aria-label="Playlist name"
                  maxLength={60}
                />
                <button type="submit" className="btn solid" disabled={queue.length === 0 || !plName.trim()}>
                  Save
                </button>
              </form>
              {playlists.length === 0 && <p className="hint">No playlists yet. Fill the queue, name it, and save.</p>}
              <ul className="list">
                {playlists.map((p) => (
                  <li key={p.id} className="pl">
                    <details>
                      <summary>
                        <strong>{p.name}</strong> <span className="hint">{p.tracks.length} songs</span>
                      </summary>
                      <ul className="list inner">
                        {p.tracks.map((t, i) => (
                          <li key={`${t.id}-${i}`}>
                            <TrackRow t={t}>
                              <button type="button" className="btn sq" onClick={() => dropFromPlaylist(p.id, i)} aria-label="Remove from playlist">
                                ✕
                              </button>
                            </TrackRow>
                          </li>
                        ))}
                      </ul>
                    </details>
                    <div className="row wrap">
                      <button type="button" className="btn solid" onClick={() => playAll(p.tracks)} disabled={!ready || p.tracks.length === 0}>
                        Play
                      </button>
                      <button type="button" className="btn" onClick={() => addToQueue(p.tracks)} disabled={p.tracks.length === 0}>
                        Add to queue
                      </button>
                      <button type="button" className="btn" onClick={() => appendQueueTo(p.id)} disabled={queue.length === 0}>
                        Add queue here
                      </button>
                      <button type="button" className="btn" onClick={() => deletePlaylist(p.id)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function TrackRow({ t, children }: { t: Track; children: React.ReactNode }) {
  return (
    <div className="track">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.thumb} alt="" width={56} height={42} loading="lazy" />
      <div className="info">
        <span className="t">{t.title}</span>
        <span className="c">{t.channel}</span>
      </div>
      <div className="acts">{children}</div>
    </div>
  );
}
