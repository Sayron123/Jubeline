"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fmtTime } from "@/shared/lib/format";
import { applyVolume, insertNext } from "@/features/puff/actions";
import { authHeaders } from "@/features/auth/headers";
import { addHistory, isLiked, setLike } from "@/features/plist/merge";
import type { PuffAction, PuffContext } from "@/features/puff/types";
import { buildState, type RemoteCmd } from "@/features/remote/protocol";
import { move, nextIndex, prevIndex, removeAt } from "@/features/queue/queue";
import { EMPTY, load, save } from "@/features/player/lib/storage";
import type { HistoryItem, Like, Plist, RepeatMode, Track } from "@/shared/lib/types";
import { useAuth } from "@/features/auth/auth";
import { useRemoteHost } from "@/features/remote/host";
import { OWNER_KEY, useSync } from "@/features/plist/use-sync";
import type { MascotState } from "@/features/mas/prefs";
import { parsePlaylistId, parseVideoId } from "@/features/player/lib/youtube";
import Link from "next/link";
import AccountPanel from "@/features/auth/account";
import InstallButton from "@/features/install/btn";
import Mascot from "@/features/mas/mas";
import MiniPlayer, { useMiniWindow } from "./mini";
import PuffChat from "@/features/puff/chat";
import { YT_STATE, loadYouTubeApi, type YTPlayer } from "@/features/player/lib/iframe";

type Tab = "search" | "queue" | "playlists" | "likes" | "history" | "puff" | "account";
type Found = { tracks: Track[]; kind: "search" | "playlist" | "video" };

const SKIP_ERRORS = [2, 5, 100, 101, 150];

export default function Player() {
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const loadedId = useRef<string | null>(null);
  const history = useRef<number[]>([]);

  const [ready, setReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [q, setQ] = useState<Track[]>(EMPTY.queue);
  const [cur, setCur] = useState(EMPTY.current);
  const [shf, setShf] = useState(EMPTY.shuffle);
  const [rep, setRep] = useState<RepeatMode>(EMPTY.repeat);
  const [vol, setVol] = useState(EMPTY.volume);

  const [allPlaylists, setPlaylists] = useState<Plist[]>(EMPTY.playlists);
  const [likes, setLikes] = useState<Like[]>(EMPTY.likes);
  const [plays, setPlays] = useState<HistoryItem[]>(EMPTY.history);
  const playlists = allPlaylists.filter((p) => !p.deleted);
  const pendingLog = useRef<Track | null>(null);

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

  const live = useRef({ queue: q, current: cur, shuffle: shf, repeat: rep, volume: vol });
  live.current = { queue: q, current: cur, shuffle: shf, repeat: rep, volume: vol };

  useEffect(() => {
    const s = load();
    setQ(s.queue);
    setCur(s.current);
    setShf(s.shuffle);
    setRep(s.repeat);
    setVol(s.volume);
    setPlaylists(s.playlists);
    setLikes(s.likes);
    setPlays(s.history);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save({ queue: q, current: cur, volume: vol, shuffle: shf, repeat: rep, playlists: allPlaylists, likes, history: plays });
  }, [hydrated, q, cur, vol, shf, rep, allPlaylists, likes, plays]);

  const playIndex = useCallback((i: number, list?: Track[], remember = true) => {
    const q = list ?? live.current.queue;
    const track = q[i];
    const p = playerRef.current;
    if (!track || !p) return;
    if (remember && live.current.current >= 0 && !list) {
      history.current = [...history.current.slice(-49), live.current.current];
    }
    if (list) history.current = [];
    setCur(i);
    setNotice("");
    loadedId.current = track.id;
    pendingLog.current = track;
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
              if (e.data === YT_STATE.PLAYING) {
                setPlaying(true);
                const t = pendingLog.current;
                if (t) {
                  pendingLog.current = null;
                  setPlays((h) => addHistory(h, { track: t, at: Date.now() }));
                }
              } else if (e.data === YT_STATE.PAUSED) setPlaying(false);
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

  useEffect(() => {
    if (ready) playerRef.current?.setVolume(vol);
  }, [ready, vol]);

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

  const playNow = (t: Track) => {
    const { queue: q, current: c } = live.current;
    const { queue: next, index: at } = insertNext(q, c, t);

    live.current = { ...live.current, queue: next, current: at };
    setQ(next);
    if (c >= 0) history.current = [...history.current.slice(-49), c];
    setCur(at);
    setNotice("");
    loadedId.current = t.id;
    pendingLog.current = t;
    playerRef.current?.loadVideoById(t.id);
  };

  const addToQueue = (tracks: Track[]) => {
    setQ((q) => [...q, ...tracks]);
    setNotice(tracks.length === 1 ? "Added to queue." : `Added ${tracks.length} songs to queue.`);
  };

  const playAll = (tracks: Track[]) => {
    if (tracks.length === 0) return;
    setQ(tracks);
    playIndex(0, tracks);
    setTab("queue");
  };

  const dropFromQueue = (i: number) => {
    const r = removeAt(q, i, cur);
    setQ(r.list);
    setCur(r.current);
    history.current = history.current.filter((h) => h !== i).map((h) => (h > i ? h - 1 : h));
    if (i === cur) {
      if (r.list.length === 0) {
        playerRef.current?.pauseVideo();
        loadedId.current = null;
      } else if (r.current >= 0) {
        playIndex(r.current, r.list, false);
      }
    }
  };

  const shift = (i: number, to: number) => {
    const r = move(q, i, to, cur);
    setQ(r.list);
    setCur(r.current);
    history.current = [];
  };

  const clearQueue = () => {
    setQ([]);
    setCur(-1);
    history.current = [];
    loadedId.current = null;
    playerRef.current?.pauseVideo();
  };

  const runActions = (actions: PuffAction[]) => {
    for (const a of actions) {
      if (a.type === "play") {
        playNow(a.track);
      } else if (a.type === "queue") {
        const { queue: q, current: c } = live.current;
        const next = a.position === "end" ? [...q, a.track] : insertNext(q, c, a.track).queue;
        live.current = { ...live.current, queue: next };
        setQ(next);
      } else if (a.type === "volume") {
        const v = applyVolume(live.current.volume, a);
        live.current = { ...live.current, volume: v };
        setVol(v);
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
            setShf(a.command === "shuffle_on");
            break;
          case "repeat_off":
            setRep("off");
            break;
          case "repeat_all":
            setRep("all");
            break;
          case "repeat_one":
            setRep("one");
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

  const auth = useAuth();
  const sync = useSync({
    userId: auth.usr?.id ?? null,
    hydrated,
    library: { playlists: allPlaylists, likes, history: plays },
    apply: (m) => {
      setPlaylists(m.playlists);
      setLikes(m.likes);
      setPlays(m.history);
    },
  });

  useEffect(() => {
    if (auth.recovering) setTab("account");
  }, [auth.recovering]);

  const signOut = async () => {
    const saved = await sync.flush();
    await auth.signOut();
    if (saved) {
      setPlaylists([]);
      setLikes([]);
      setPlays([]);
      try {
        localStorage.removeItem(OWNER_KEY);
      } catch {}
    } else {
      setNotice("Signed out. Some changes could not upload yet, so they stayed on this device.");
    }
  };

  const runRemote = (c: RemoteCmd) => {
    const p = playerRef.current;
    switch (c.t) {
      case "toggle":
        togglePlay();
        break;
      case "next":
        goNext();
        break;
      case "prev":
        goPrev();
        break;
      case "seek":
        p?.seekTo(c.to, true);
        setTime(c.to);
        break;
      case "volume":
        live.current = { ...live.current, volume: c.set };
        setVol(c.set);
        break;
      case "shuffle":
        setShf(c.on);
        break;
      case "repeat":
        setRep(c.mode);
        break;
      case "play":
        playNow(c.track);
        break;
      case "queue":
        runActions([{ type: "queue", track: c.track, position: "end" }]);
        break;
      case "playIndex":
        if (c.i < live.current.queue.length) playIndex(c.i);
        break;
    }
  };
  const remote = useRemoteHost({
    userId: auth.usr?.id ?? null,
    getState: () => buildState({ playing, queue: q, current: cur, time, duration, volume: vol, shuffle: shf, repeat: rep }),
    onCmd: runRemote,
  });
  const mini = useMiniWindow();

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
      const res = await fetch(url, { headers: url.startsWith("/api/search") ? await authHeaders() : undefined });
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

  const saveQueueAs = (e: React.FormEvent) => {
    e.preventDefault();
    const name = plName.trim();
    if (!name || q.length === 0) return;
    setPlaylists((p) => [...p, { id: crypto.randomUUID(), name, tracks: q, updatedAt: Date.now() }]);
    setPlName("");
    setNotice(`Saved "${name}".`);
  };

  const appendQueueTo = (id: string) =>
    setPlaylists((all) =>
      all.map((p) => {
        if (p.id !== id) return p;
        const have = new Set(p.tracks.map((t) => t.id));
        return { ...p, tracks: [...p.tracks, ...q.filter((t) => !have.has(t.id))], updatedAt: Date.now() };
      }),
    );

  const dropFromPlaylist = (id: string, trackIndex: number) =>
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, tracks: p.tracks.filter((_, i) => i !== trackIndex), updatedAt: Date.now() } : p)));

  const deletePlaylist = (id: string) =>
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, tracks: [], deleted: true, updatedAt: Date.now() } : p)));

  const toggleLike = (t: Track) => setLikes((l) => setLike(l, t, !isLiked(l, t.id)));
  const likedTracks = likes.filter((l) => l.liked).map((l) => l.track);

  const track = cur >= 0 ? q[cur] : undefined;
  const shownTime = seeking ?? time;

  return (
    <main className="app">
      <Mascot state={chatState ?? (playing ? "listening" : "idle")} />
      <MiniPlayer
        win={mini.win}
        track={cur >= 0 ? q[cur] : undefined}
        playing={playing}
        time={time}
        duration={duration}
        liked={cur >= 0 && q[cur] ? isLiked(likes, q[cur].id) : false}
        onToggle={togglePlay}
        onPrev={goPrev}
        onNext={() => goNext()}
        onLike={() => cur >= 0 && q[cur] && toggleLike(q[cur])}
      />
      <header className="top">
        <h1>Jubeline</h1>
        <p>Music remote</p>
        <div className="top-actions">
          <InstallButton />
          {auth.usr ? (
            <button type="button" className="btn solid" onClick={() => setTab("account")}>
              Account
            </button>
          ) : (
            <Link href="/login" className="btn solid">
              Sign in
            </Link>
          )}
        </div>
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
          {track && (
            <button type="button" className={isLiked(likes, track.id) ? "ico on like" : "ico like"} aria-pressed={isLiked(likes, track.id)} onClick={() => toggleLike(track)}>
              ♥ {isLiked(likes, track.id) ? "Liked" : "Like"}
            </button>
          )}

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
              className={shf ? "ico on" : "ico"}
              aria-pressed={shf}
              onClick={() => setShf((s) => !s)}
              title="Shuffle"
            >
              Shuffle
            </button>
            <button type="button" className="ico" onClick={goPrev} disabled={!track} aria-label="Previous">
              ⏮
            </button>
            <button type="button" className="play" onClick={togglePlay} disabled={!ready || q.length === 0} aria-label={playing ? "Pause" : "Play"}>
              {playing ? "⏸" : "▶"}
            </button>
            <button type="button" className="ico" onClick={() => goNext()} disabled={q.length === 0} aria-label="Next">
              ⏭
            </button>
            <button
              type="button"
              className={rep !== "off" ? "ico on" : "ico"}
              onClick={() => setRep((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
              title="Repeat"
            >
              Repeat {rep === "off" ? "off" : rep === "all" ? "all" : "one"}
            </button>
          </div>

          <label className="vol">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={vol}
              onChange={(e) => setVol(Number(e.target.value))}
              aria-label="Volume"
            />
          </label>
        </section>

        <section className="side" aria-label="Library">
          <div className="tabs" role="tablist">
            {(["search", "queue", "playlists", "likes", "history", "puff", "account"] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? "tab on" : "tab"}
                onClick={() => setTab(t)}
              >
                {t === "search"
                  ? "Search"
                  : t === "queue"
                    ? `Queue (${q.length})`
                    : t === "puff"
                      ? "Puff"
                      : t === "likes"
                        ? `Likes (${likedTracks.length})`
                        : t === "history"
                          ? "History"
                          : t === "account"
                            ? auth.usr
                              ? "Account"
                              : "Sign in"
                            : `Playlists (${playlists.length})`}
              </button>
            ))}
          </div>

          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}

          <div hidden={tab !== "puff"}>
            <PuffChat getContext={puffContext} onActions={runActions} onState={setChatState} />
          </div>

          {tab === "account" && (
            <AccountPanel
              auth={auth}
              sync={sync.status}
              onSyncNow={() => void sync.syncNow()}
              onSignOut={() => void signOut()}
              remote={remote}
              mini={{ supported: mini.supported, open: mini.win !== null, error: mini.error, onOpen: () => void mini.open(), onClose: mini.close }}
            />
          )}

          {tab === "likes" && (
            <div className="panel">
              {likedTracks.length === 0 ? (
                <p className="hint">No likes yet. Tap Like under the player.</p>
              ) : (
                <>
                  <div className="row">
                    <button type="button" className="btn solid" onClick={() => playAll(likedTracks)} disabled={!ready}>
                      Play all
                    </button>
                    <button type="button" className="btn" onClick={() => addToQueue(likedTracks)}>
                      Add all
                    </button>
                  </div>
                  <ul className="list">
                    {likedTracks.map((t) => (
                      <li key={t.id}>
                        <TrackRow t={t}>
                          <button type="button" className="btn solid" onClick={() => playNow(t)} disabled={!ready}>
                            Play
                          </button>
                          <button type="button" className="btn" onClick={() => addToQueue([t])}>
                            Add
                          </button>
                          <button type="button" className="btn sq" onClick={() => toggleLike(t)} aria-label="Remove like">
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

          {tab === "history" && (
            <div className="panel">
              {plays.length === 0 ? (
                <p className="hint">Songs you play show up here.</p>
              ) : (
                <ul className="list">
                  {plays.map((h) => (
                    <li key={`${h.track.id}-${h.at}`}>
                      <TrackRow t={h.track}>
                        <span className="hint">{new Date(h.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                        <button type="button" className="btn solid" onClick={() => playNow(h.track)} disabled={!ready}>
                          Play
                        </button>
                        <button type="button" className="btn" onClick={() => addToQueue([h.track])}>
                          Add
                        </button>
                      </TrackRow>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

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
              {q.length === 0 ? (
                <p className="hint">The queue is empty.</p>
              ) : (
                <>
                  <div className="row">
                    <button type="button" className="btn" onClick={clearQueue}>
                      Clear queue
                    </button>
                  </div>
                  <ul className="list">
                    {q.map((t, i) => (
                      <li key={`${t.id}-${i}`} className={i === cur ? "cur" : ""}>
                        <TrackRow t={t}>
                          <button type="button" className="btn" onClick={() => playIndex(i)} disabled={!ready} aria-label={`Play ${t.title}`}>
                            Play
                          </button>
                          <button type="button" className="btn sq" onClick={() => shift(i, i - 1)} disabled={i === 0} aria-label="Move up">
                            ↑
                          </button>
                          <button type="button" className="btn sq" onClick={() => shift(i, i + 1)} disabled={i === q.length - 1} aria-label="Move down">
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
                <button type="submit" className="btn solid" disabled={q.length === 0 || !plName.trim()}>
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
                      <button type="button" className="btn" onClick={() => appendQueueTo(p.id)} disabled={q.length === 0}>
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

      <img src={t.thumb} alt="" width={56} height={42} loading="lazy" />
      <div className="info">
        <span className="t">{t.title}</span>
        <span className="c">{t.channel}</span>
      </div>
      <div className="acts">{children}</div>
    </div>
  );
}
