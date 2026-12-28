"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  addedNotice,
  addMany,
  applyVolume,
  dedupeSaved,
  followInsert,
  followMove,
  insertNext,
  placeNext,
  unique,
} from "@/features/puff/actions";
import FollowButton from "@/features/follow/button";
import { lookUp } from "@/features/follow/ask";
import { followed, isFollowed, MOST, rename, setFollow } from "@/features/follow/follow";
import { topicOf } from "@/features/follow/news";
import FollowingPage from "@/features/follow/page";
import KeepFollows, { firstFollow } from "@/features/follow/keep";
import { aged, followOf, linkTopic } from "@/features/follow/own";
import OwnChannel from "@/features/follow/own-channel";
import { useOwn } from "@/features/follow/use-own";
import FindPage from "@/features/start/page";
import { addHistory, isLiked, setLike } from "@/features/plist/merge";
import { aboutMine, library } from "@/features/puff/mine";
import type { PuffAction, PuffContext } from "@/features/puff/types";
import { buildState, type RemoteCmd } from "@/features/remote/protocol";
import { move, nextIndex, prevIndex, removeAt, skipIndex, soonIndex } from "@/features/queue/queue";
import { PhoneSong, PhoneSortable, Songs } from "@/features/queue/phone-row";
import { SongActs, TrackRow, type SongActions } from "@/features/queue/row";
import { headingOf } from "@/features/queue/find";
import { GuessBox } from "@/features/queue/guess-box";
import { MineFirst } from "@/features/queue/mine-list";
import { steady } from "@/features/player/ui/phone/press";
import { addPast, clearPast } from "@/features/queue/past";
import { Finder, SearchForm, Seeking, useSearch } from "@/features/queue/search";
import { EMPTY, forget, load, save } from "@/features/player/lib/storage";
import type { Follow, HistoryItem, Like, Plist, RepeatMode, Track } from "@/shared/lib/types";
import { useAuth } from "@/features/auth/auth";
import { AskPc } from "@/features/remote/control";
import { usePcs, useRemoteHost } from "@/features/remote/host";
import { useSync } from "@/features/plist/use-sync";
import { kidsIn, renew, swap } from "@/features/plist/fresh";
import { useFresh } from "@/features/plist/use-fresh";
import type { MascotState } from "@/features/mas/prefs";
import { away, useAway } from "../hooks/away";
import { heardPlayer, inSight, useFloat } from "../hooks/float";
import { full, useFull } from "../hooks/full";
import { useJump } from "../hooks/jump";
import { useRoom } from "../hooks/room";
import { useSide } from "../hooks/side";
import { useSheet } from "./phone/sheet";
import { Grip } from "./phone/grip";
import { useBar } from "./phone/tuck";
import { useShortcuts } from "../hooks/shortcuts";
import { tab as page, useTab } from "../hooks/tab";
import { useTaskbar } from "../hooks/taskbar";
import { phoneVolume, usePhoneVolume } from "../hooks/volume";
import Lists from "@/features/plist/lists";
import { addNewList } from "@/features/plist/folder";
import { duckedVolume } from "@/features/puff/live";
import { HumButton, HumPanel, useHum } from "@/features/hum/hum";
import Picker from "@/features/plist/picker";
import PrefPanel from "@/features/settings/panel";
import { useCfg } from "@/features/settings/provider";
import { invoke, useDesktop } from "@/features/dev/bridge";
import { grab, shrink, toggleMaximize, useWindowState } from "@/features/dev/window";
import { popOut, shapeTo, TopEdge } from "@/features/dev/shape";
import { Icn, Slider } from "@/shared/ui";
import Brand from "@/shared/ui/brand";
import Credit from "@/shared/ui/credit";
import {
  ThumbsUp,
  MessageCircle,
  ListMusic,
  ListPlus,
  Search,
  History,
  Library,
  UserRound,
  UserRoundCheck,
  Minus,
  X,
  Shuffle,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Settings,
  Maximize2,
  Square,
  Copy,
  PictureInPicture2,
  Captions,
  SlidersHorizontal,
  Share2,
  type LucideIcon,
} from "lucide-react";
import "@/styles/player.css";
import "@/styles/phone.css";
import "@/styles/web.css";
import "@/styles/mini.css";
import "@/styles/full.css";
import "@/styles/like.css";
import "@/styles/float.css";
import "@/styles/follow.css";
import "@/styles/start.css";
import { Link } from "@/shared/nav";
import AccountPanel from "@/features/auth/account";
import { InstallCard } from "@/features/install/btn";
import Mascot from "@/features/mas/mas";
import MiniPlayer, { useMiniWindow } from "./mini";
import { BottomBar, MiniBar, titleOf, TopBar } from "./phone/bars";
import SwipePage from "./phone/swipe";
import Glow from "./glow";
import PhoneLibrary, { Chips, type Opened } from "./phone/library";
import { back, BackPages, BackStep } from "./back";
import { FullBar, FullButton } from "./full";
import LikeButton from "./like";
import Seek from "./seek";
import Tool from "./tool";
import { NowPanel, PlayBar, Sidebar } from "./web";
import PuffChat from "@/features/puff/chat";
import type { Page as InfoPage } from "@/features/info/popup";
import { UpdateNote } from "@/features/update/update";
import { retryGuides } from "@/features/info/guides";
import { AgreeOver } from "@/features/legal/card";
import { useAgreed } from "@/features/legal/use-agreed";
import type { Step } from "@/features/welcome/steps";
import { useStep } from "@/features/welcome/use-steps";
import Welcome from "@/features/welcome/welcome";
import { YT_STATE, loadYouTubeApi, type VideoAt, type YTPlayer } from "@/features/player/lib/iframe";
import { PLAIN, playerVars, resumeAt, startFor, watchUrl, type Look, type Resume } from "@/features/player/lib/look";
import { isSounding } from "@/features/player/lib/away";
import { makeClock } from "@/features/player/lib/clock";
import { pageOf, partsOf, tabOf, type Tab, type View } from "@/features/player/lib/phone";
import { usePhone } from "@/shared/hooks/phone";
import { useReducedMotion } from "@/shared/hooks/motion";

const tabs: [Tab, string, LucideIcon][] = [
  ["search", "Search", Search],
  ["queue", "Queue", ListMusic],
  ["playlists", "Playlists", Library],
  ["likes", "Likes", ThumbsUp],
  ["following", "Following", UserRoundCheck],
  ["history", "History", History],
  ["puff", "Puff", MessageCircle],
  ["account", "Account", UserRound],
];
const NO_ROOM = "Paused, as the video has no room on the screen. The song goes on when it fits again.";
const SKIP_ERRORS = [2, 5, 100, 101, 150];

/** Starts a song. While nobody can see the video, as in a hidden tab or behind another app, it is only made ready. */
function startSong(p: YTPlayer | null, song: string | VideoAt) {
  if (inSight() && !page.waits()) p?.loadVideoById(song);
  else p?.cueVideoById(song);
}

export default function Player() {
  const auth = useAuth();
  const agreed = useAgreed();
  const step = useStep(auth);
  if (!auth.ready || agreed === null)
    return (
      <main className="desk" aria-busy="true">
        <Brand />
      </main>
    );
  // Agreeing, and then the end of the questions for new people, makes a new player, so it starts just as it does for
  // somebody who did all that before.
  const asleep = !agreed || step !== null;
  return <WindowPlayer key={`${auth.usr?.id ?? "guest"}-${asleep}`} auth={auth} asleep={asleep} step={agreed ? step : null} />;
}

type WindowProps = {
  auth: ReturnType<typeof useAuth>;
  /** Only the look, behind the first cards. It loads no songs, so it can't play, sync or ask YouTube. */
  asleep: boolean;
  /** The question for a new person, once they agreed. */
  step: Step | null;
};

function WindowPlayer({ auth, asleep, step }: WindowProps) {
  const id = auth.usr?.id;
  const [prefs, setPrefs] = useState(false);
  const [info, setInfo] = useState<InfoPage | null>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const { cfg } = useCfg();
  const native = useDesktop();
  const phone = usePhone();
  // The three layouts: the phone's, the desktop app's window, and the website's page on a PC or tablet.
  const web = !phone && !native;
  const side = useSide();
  const { maximized, mini: shrunk } = useWindowState();
  const [started, setStarted] = useState(false);
  const prevVol = useRef(80);
  const stack = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const loadedId = useRef<string | null>(null);
  const history = useRef<number[]>([]);
  const soon = useRef<Track[]>([]);
  // Captions and YouTube's own controls are set when a player is made, so changing them rebuilds it (look.ts).
  const [look, setLook] = useState<Look>(PLAIN);
  const { captions, controls } = look;
  const [looks, setLooks] = useState(true);
  const pickUp = useRef<Resume | null>(null);
  // The queue ran out and the player was taken away. Previous then starts the last song again.
  const over = useRef(false);
  /** The songs that could not be played, by id, since one last did. */
  const failed = useRef(new Set<string>());
  // A song was asked to play and has not yet played or paused. With the player's state it says whether music
  // counts as playing for the desktop app's hidden-window rule (features/player/lib/away.ts).
  const loading = useRef(false);

  const [ready, setReady] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [q, setQ] = useState<Track[]>(EMPTY.queue);
  const [cur, setCur] = useState(EMPTY.current);
  const [shf, setShf] = useState(EMPTY.shuffle);
  const [rep, setRep] = useState<RepeatMode>(EMPTY.repeat);
  // Jubeline's own volume. In the Android app the phone's volume takes its place, and this one is only kept as saved.
  const [own, setOwn] = useState(EMPTY.volume);
  const onPhone = usePhoneVolume();
  const vol = onPhone ?? own;
  // The phone already makes the music quieter, so YouTube's player stays at its loudest there.
  const loud = onPhone === null ? own : 100;

  const [allPlaylists, setPlaylists] = useState<Plist[]>(EMPTY.playlists);
  const [likes, setLikes] = useState<Like[]>(EMPTY.likes);
  const [plays, setPlays] = useState<HistoryItem[]>(EMPTY.history);
  const [follows, setFollows] = useState<Follow[]>(EMPTY.follows);
  /** The song whose channel is being looked up for Follow. */
  const [asking, setAsking] = useState("");
  /** The artist a guest just followed for the first time, to offer an account. */
  const [keeping, setKeeping] = useState("");
  const playlists = allPlaylists.filter((p) => !p.deleted);
  const pendingLog = useRef<Track | null>(null);

  const [playing, setPlaying] = useState(false);
  const [clock] = useState(makeClock);
  const room = useRoom({
    sounding: () => sounding(),
    pause: () => {
      playerRef.current?.pauseVideo();
      setNotice(NO_ROOM);
    },
    resume: () => {
      setNotice((n) => (n === NO_ROOM ? "" : n));
      resume();
    },
  });

  const [view, setView] = useState<View>(() => (phone ? back.page() : "home"));
  // Home on a phone: the sheet of controls. It keeps its own position, so moving it renders nothing here.
  const sheet = useSheet(room.check);
  // The other pages: the bar with the song, which swipes hide. A new page, a new song and an error bring it back.
  const bar = useBar();
  // Only the device's own setting. Animated background is locked on phones, so it could not be turned back on there.
  const still = useReducedMotion();
  // What is on screen: a PC has no Home and no library overview, so it shows the tab that fits.
  const tab: View = phone ? view : tabOf(view);
  const [opened, setOpened] = useState<Opened>({ id: "", open: false });
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState<Track[] | null>(null);
  const find = useSearch(setNotice, (words) => addPast(words, id));
  const { found, seeking, remaining } = find;
  const [chatState, setChatState] = useState<MascotState | null>(null);
  const [chatStarted, setChatStarted] = useState(false);

  const hum = useHum({
    hold: () => {
      if (!sounding()) return false;
      playerRef.current?.pauseVideo();
      return true;
    },
    resume: () => resume(),
    notify: setNotice,
  });

  const live = useRef({ queue: q, current: cur, shuffle: shf, repeat: rep, volume: vol, loud });
  live.current = { queue: q, current: cur, shuffle: shf, repeat: rep, volume: vol, loud };

  /** Sets the volume, or changes it by an amount: the phone's in the Android app, Jubeline's own everywhere else. */
  const setVol = (a: { set?: number; delta?: number }) => {
    if (phoneVolume && onPhone !== null) {
      if (a.set !== undefined) phoneVolume.set(a.set);
      else phoneVolume.by(a.delta ?? 0);
      live.current = { ...live.current, volume: phoneVolume.get() ?? live.current.volume };
      return;
    }
    const v = applyVolume(live.current.volume, a);
    live.current = { ...live.current, volume: v, loud: v };
    setOwn(v);
  };

  useEffect(() => {
    if (asleep) return;
    const s = load(id);
    // A queue saved with repeats is cleaned once here. The song that is playing keeps its place.
    const clean = dedupeSaved(s.queue, s.current);
    setQ(clean.queue);
    setCur(clean.current);
    setShf(s.shuffle);
    setRep(s.repeat);
    setOwn(s.volume);
    setPlaylists(s.playlists);
    setLikes(s.likes);
    setPlays(s.history);
    setFollows(s.follows);
    setHydrated(true);
  }, [id, asleep]);

  useEffect(() => {
    if (hydrated)
      save(
        {
          queue: q,
          current: cur,
          volume: own,
          shuffle: shf,
          repeat: rep,
          playlists: allPlaylists,
          likes,
          history: plays,
          follows,
        },
        id,
      );
  }, [id, hydrated, q, cur, own, shf, rep, allPlaylists, likes, plays, follows]);

  const playIndex = useCallback((i: number, list?: Track[], remember = true) => {
    const q = list ?? live.current.queue;
    const track = q[i];
    const p = playerRef.current;
    if (!track) return;
    if (remember && live.current.current >= 0 && !list) {
      history.current = [...history.current.slice(-49), live.current.current];
    }
    if (list) history.current = [];
    soon.current = soon.current.filter((t) => t !== track);
    bar.show();
    setCur(i);
    setNotice("");
    pickUp.current = null;
    over.current = false;
    loadedId.current = track.id;
    pendingLog.current = track;
    loading.current = true;
    away.play();
    setStarted(true);
    startSong(p, track.id);
  }, [bar]);

  /** Takes the player away, as at the end of the queue: the page shows the cover art until a song starts. */
  const unload = useCallback(() => {
    loadedId.current = null;
    loading.current = false;
    pendingLog.current = null;
    pickUp.current = null;
    setStarted(false);
    setReady(true);
    setPlaying(false);
    clock.set({ time: 0, duration: 0 });
  }, [clock]);

  const goNext = useCallback(
    (auto = false, skip = false) => {
      const { queue: q, current: c, shuffle: sh, repeat: rp } = live.current;
      const loop = auto && !skip && rp === "one";
      const at = { length: q.length, index: c, shuffle: sh };
      const n =
        (sh && !loop ? soonIndex(soon.current, q) : null) ??
        (skip
          ? skipIndex({ ...at, repeat: rp, failed: (i) => failed.current.has(q[i].id) })
          : nextIndex({ ...at, repeat: auto ? rp : rp === "one" ? "all" : rp }));
      if (n === null) {
        failed.current.clear();
        // The last song ended. Removing the player, not covering it, also removes YouTube's end screen.
        if (auto) {
          unload();
          over.current = true;
        }
        return false;
      }
      playIndex(n);
      return true;
    },
    [playIndex, unload],
  );

  /** Goes to the song before, however long this one has played. False if there is none. */
  const goBack = useCallback(() => {
    const { queue: q, current: c } = live.current;
    const r = prevIndex(history.current, q.length, c);
    if (!r) return false;
    history.current = r.history;
    playIndex(r.index, undefined, false);
    return true;
  }, [playIndex]);

  const goPrev = useCallback(() => {
    const p = playerRef.current;
    if (p && p.getCurrentTime() > 3) {
      p.seekTo(0, true);
      return;
    }
    const { queue: q, current: c } = live.current;
    // Same rule as above: the last song played to its end, so Previous starts it again.
    if (over.current && q[c]) {
      playIndex(c, undefined, false);
      return;
    }
    goBack();
  }, [playIndex, goBack]);

  useEffect(() => {
    if (!started) return;
    setReady(false);
    let cancelled = false;
    let created: YTPlayer | null = null;
    let holder: HTMLDivElement | null = null;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !stageRef.current) return;
        holder = document.createElement("div");
        stageRef.current.appendChild(holder);
        created = new YT.Player(holder, {
          width: "100%",
          height: "100%",
          playerVars: playerVars({ captions, controls }, window.location.origin),
          events: {
            onReady: () => {
              playerRef.current = created;
              setLooks(created?.looks !== false);
              setReady(true);
              const id = loadedId.current;
              // The note stays until the song plays or is paused: a player that is still loading reports 0.
              const note = pickUp.current;
              if (!id || !created) return;
              // After a rebuild the same song goes on at the same second, playing or paused as it was.
              const start = startFor(id, note);
              if (start.how === "cue") created.cueVideoById(start.arg);
              else {
                loading.current = true;
                startSong(created, start.arg);
              }
            },
            onStateChange: (e) => {
              if (e.data === YT_STATE.PLAYING || e.data === YT_STATE.PAUSED) pickUp.current = null;
              if (e.data === YT_STATE.PLAYING || e.data === YT_STATE.BUFFERING) {
                // Music that starts while the microphone listens would be recorded too, so it waits.
                // Out of sight it is paused for good, by heardPlayer below.
                if (inSight() && hum.mustWait()) created?.pauseVideo();
                away.sound();
                page.sound();
                room.check();
              }
              if (e.data !== YT_STATE.BUFFERING && e.data !== YT_STATE.UNSTARTED) loading.current = false;
              if (e.data === YT_STATE.PLAYING) {
                setPlaying(true);
                failed.current.clear();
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
              heardPlayer();
            },
            onError: (e) => {
              loading.current = false;
              bar.show();
              if (!SKIP_ERRORS.includes(e.data)) {
                setNotice("YouTube couldn’t start this video. Try another song or check your connection.");
                return;
              }
              const t = live.current.queue[live.current.current];
              if (t) failed.current.add(t.id);
              goNext(true, true);
              setNotice(`Skipped "${t?.title ?? "a video"}": it can't be played here.`);
            },
          },
        });
      })
      .catch((err: Error) => {
        bar.show();
        setNotice(err.message);
        setStarted(false);
        setReady(true);
      });
    return () => {
      cancelled = true;
      created?.destroy();
      // Rebuilds would otherwise leave an empty holder behind each time.
      holder?.remove();
      playerRef.current = null;
    };
  }, [goNext, started, captions, controls, room, hum, bar]);

  // While Puff's voice chat ducks the music, a new volume stays ducked until the chat lets go.
  const ducked = useRef(false);
  useEffect(() => {
    if (ready) playerRef.current?.setVolume(duckedVolume(loud, ducked.current));
  }, [ready, loud]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      // A player rebuilt a moment ago can report NaN until its video loads.
      const at = p.getCurrentTime();
      const length = p.getDuration();
      clock.set({ ...(Number.isFinite(at) && { time: at }), ...(Number.isFinite(length) && { duration: length }) });
    }, 500);
    return () => clearInterval(t);
  }, [playing, clock]);

  const sounding = () => isSounding(playerRef.current?.getPlayerState() ?? null, loading.current);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p && started) return;
    const track = live.current.queue[live.current.current];
    if (!track) {
      if (live.current.queue.length > 0) playIndex(0);
      return;
    }
    if (!p || loadedId.current !== track.id) {
      playIndex(live.current.current, undefined, false);
      return;
    }
    if (p.getPlayerState() === YT_STATE.PLAYING) p.pauseVideo();
    else if (inSight() && !page.waits()) {
      away.play();
      p.playVideo();
    }
  };

  const resume = () => {
    const p = playerRef.current;
    const t = live.current.queue[live.current.current];
    if (!t) {
      if (live.current.queue.length > 0) playIndex(0);
      return;
    }
    if (!p || loadedId.current !== t.id) playIndex(live.current.current, undefined, false);
    else if (inSight() && !page.waits()) {
      away.play();
      p.playVideo();
    }
  };

  const seekTo = (to: number) => {
    playerRef.current?.seekTo(to, true);
    clock.set({ time: to });
  };

  const playNow = (t: Track) => {
    const { queue: q, current: c } = live.current;
    // A song that is already queued is jumped to, not added again.
    const { queue: next, index: at } = insertNext(q, c, t);
    if (next !== q) history.current = history.current.map((h) => followInsert(h, at));

    live.current = { ...live.current, queue: next, current: at };
    setQ(next);
    if (c >= 0 && c !== at) history.current = [...history.current.slice(-49), c];
    soon.current = soon.current.filter((x) => x !== next[at]);
    bar.show();
    setCur(at);
    setNotice("");
    pickUp.current = null;
    over.current = false;
    loadedId.current = t.id;
    pendingLog.current = t;
    loading.current = true;
    away.play();
    setStarted(true);
    startSong(playerRef.current, t.id);
  };

  const addToQueue = (tracks: Track[]) => {
    const r = addMany(live.current.queue, tracks);
    live.current = { ...live.current, queue: r.queue };
    setQ(r.queue);
    setNotice(addedNotice(r.added, r.skipped));
  };

  /**
   * Puts a song right after the current one, which keeps playing or stays paused. A song that is already
   * queued moves there. The song that is playing stays as it is. Returns false for that last case.
   */
  const queueNext = (track: Track) => {
    const { queue: q, current: c } = live.current;
    const r = placeNext(q, c, track);
    if (r.status === "playing") return false;
    if (r.queue !== q) {
      live.current = { ...live.current, queue: r.queue, current: r.cur };
      setQ(r.queue);
      setCur(r.cur);
      history.current = history.current.map((h) => (r.status === "added" ? followInsert(h, r.at) : followMove(h, r.from, r.at)));
    }
    soon.current = [r.item, ...soon.current.filter((x) => x !== r.item)];
    return true;
  };

  /** Shows a page or a tab. It starts at its top, and takes the focus when the pressed button is gone. */
  const go = (to: View) => {
    bar.show();
    setView(to);
    if (native) return;
    // On the website Settings is a page like the others. On a phone it lies on top and closes by itself.
    if (web) setPrefs(false);
    const body = stack.current?.querySelector<HTMLElement>(".stack-body");
    body?.scrollTo(0, 0);
    if (phone && to !== view) {
      sheet.reset();
      // The new page comes in from below, so nothing passes over the video. `translate` adds to the sheet's place.
      if (!still) body?.animate([{ opacity: 0.2, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    }
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) body?.focus({ preventScroll: true });
    });
  };
  /** The same, for a press on a tab, a tile or a bar. */
  const open = (to: View) => {
    setNotice("");
    setOpened((o) => ({ ...o, open: false }));
    go(to);
  };

  const playAll = (tracks: Track[], to: View = phone ? "home" : "queue") => {
    const list = unique(tracks);
    if (list.length === 0) return;
    setQ(list);
    playIndex(0, list);
    go(to);
  };

  /** Starts the first song of a row. The others follow it, or the queue that is there, which stays as it is. */
  const startRow = (tracks: Track[]) => {
    if (live.current.queue.length) playNow(tracks[0]);
    else playAll(tracks, view);
  };

  /** Swipe in the bottom bar: goes on with the song that is there, or starts the liked songs. */
  const openSwipe = () => {
    if (!track && ready && likedTracks.length) playAll(likedTracks, "swipe");
    else open("swipe");
  };

  const dropFromQueue = (i: number) => {
    const r = removeAt(q, i, cur);
    setQ(r.list);
    setCur(r.current);
    history.current = history.current.filter((h) => h !== i).map((h) => (h > i ? h - 1 : h));
    if (i === cur) {
      if (r.list.length === 0) {
        playerRef.current?.pauseVideo();
        unload();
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
    over.current = false;
    unload();
    playerRef.current?.pauseVideo();
  };

  /**
   * Turns captions or YouTube's controls on or off. The player is made again at the same second, so the song,
   * its volume and playing or paused stay. Quick presses, or presses while a song loads, keep the first note.
   */
  const relook = (change: Partial<Look>) => {
    const p = playerRef.current;
    pickUp.current = resumeAt(loadedId.current, p ? p.getPlayerState() : null, p ? p.getCurrentTime() : 0, pickUp.current);
    setLook((l) => ({ ...l, ...change }));
  };

  /** Copies the song's YouTube link and says whether that worked. */
  const share = async (t: Track) => {
    const url = watchUrl(t.id);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied. Paste it anywhere to share this song.");
    } catch {
      setNotice(`Couldn't copy the link. Here it is: ${url}`);
    }
  };

  /** Runs Puff's actions. Returns a note when Puff's reply may say more than what happened. */
  const runActions = (actions: PuffAction[]) => {
    const notes: string[] = [];
    for (const a of actions) {
      if (a.type === "play") {
        playNow(a.track);
      } else if (a.type === "queue" && a.position === "next") {
        if (!queueNext(a.track)) notes.push(`“${a.track.title}” is already playing.`);
      } else if (a.type === "queue") {
        const r = addMany(live.current.queue, [a.track]);
        live.current = { ...live.current, queue: r.queue };
        setQ(r.queue);
        if (r.added === 0) notes.push(`“${a.track.title}” was already in the queue.`);
      } else if (a.type === "volume") {
        setVol(a);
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
    return notes.join(" ") || undefined;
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

  const sync = useSync({
    userId: auth.usr?.id ?? null,
    hydrated,
    library: { playlists: allPlaylists, likes, history: plays, follows },
    apply: (m) => {
      setPlaylists(m.playlists);
      setLikes(m.likes);
      setPlays(m.history);
      setFollows(m.follows);
    },
    update: setPlaylists,
  });

  /** Puts newer details of songs into everything that is kept. */
  const refresh = (known: Map<string, Track>) => {
    const one = swap(known);
    const none = { playlists: [], likes: [], history: [] };
    setQ((list) => list.map(one));
    // "Start next" finds its songs in the queue by reference.
    soon.current = soon.current.map(one);
    setPlaylists((playlists) => renew({ ...none, playlists }, known).playlists);
    setLikes((likes) => renew({ ...none, likes }, known).likes);
    setPlays((history) => renew({ ...none, history }, known).history);
    sync.forgetKids(kidsIn(plays, known));
  };
  useFresh(hydrated ? { queue: q, playlists: allPlaylists, likes, history: plays } : null, refresh);

  useEffect(() => {
    if (auth.recovering) setView("account");
  }, [auth.recovering]);

  const signOut = async () => {
    const saved = await sync.flush();
    await auth.signOut();
    if (id) clearPast(id);
    if (saved) {
      setPlaylists([]);
      setLikes([]);
      setPlays([]);
      setFollows([]);
      try {
        if (id) forget(id);
      } catch {}
    } else {
      setNotice("Signed out. Some changes could not upload yet, so they stayed on this device.");
    }
  };

  const runRemote = (c: RemoteCmd) => {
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
        seekTo(c.to);
        break;
      case "volume":
        setVol({ set: c.set });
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
  const online = asleep ? null : (auth.usr?.id ?? null);
  const remote = useRemoteHost({
    userId: online,
    getState: () =>
      buildState({ playing, queue: q, current: cur, ...clock.get(), volume: vol, shuffle: shf, repeat: rep }),
    onCmd: runRemote,
  });
  const pcs = usePcs(online);
  const mini = useMiniWindow();

  const closePrefs = () => {
    setPrefs(false);
    gear.current?.focus();
  };
  const songs: SongActions = {
    ready,
    start: playNow,
    queue: (t) => addToQueue([t]),
    save: (t) => setSaving([t]),
  };
  const toggleLike = (t: Track) => setLikes((l) => setLike(l, t, !isLiked(l, t.id)));
  /** For a "- Topic" channel, which can't be followed. */
  const artistsOwn = useOwn(() => [...(find.found?.tracks ?? []).map((t) => aged(t)), ...q, ...likedTracks, ...plays.map((p) => p.track)]);
  /** @param from - the "- Topic" channel the artist was picked for */
  const followNow = (song: Track, from?: string) => {
    if (followed(follows).length >= MOST) return setNotice(`You follow ${MOST} artists, which is the most. Unfollow one in Following first.`);
    setFollows((l) => {
      const next = isFollowed(l, song.channelId) ? l : setFollow(l, song.channelId!, true, song);
      return from ? linkTopic(next, song.channelId!, from) : next;
    });
    if (auth.configured && !auth.usr && firstFollow()) setKeeping(song.channel);
    else setNotice(`You follow ${song.channel}. New videos are in Following.`);
  };
  /** Follows the artist of a song, or stops. A song saved by an older version has no channel yet, so YouTube is asked. */
  const toggleFollow = async (song: Track) => {
    const had = followOf(follows, song);
    if (had) return setFollows((l) => setFollow(l, had.id, false));
    const topic = topicOf(song.channel);
    if (topic) return void artistsOwn.start(topic, song.channelId);
    let t: Track | null = song;
    if (!t.channelId) {
      setAsking(song.id);
      t = await lookUp(song.id);
      setAsking("");
      if (t) refresh(new Map([[t.id, t]]));
    }
    if (!t?.channelId) return setNotice("Couldn’t find this artist on YouTube right now. Try again later.");
    // The song was saved without its channel, so only now it is clear whether it is a "- Topic" one.
    const late = topicOf(t.channel);
    if (late) return void artistsOwn.start(late, t.channelId);
    followNow(t);
  };
  const artists = followed(follows);
  const likedTracks = likes.filter((l) => l.liked).map((l) => l.track);

  const track = cur >= 0 ? q[cur] : undefined;
  // Same rules as the Previous, Start and Next buttons below.
  useTaskbar({ track, playing, play: ready && q.length > 0, prev: !!track, next: q.length > 0 });
  useAway({
    small: shrunk,
    sounding,
    pause: () => playerRef.current?.pauseVideo(),
    resume,
  });
  useTab({ sounding, pause: () => playerRef.current?.pauseVideo(), resume });
  useFloat(
    {
      track,
      ready: hydrated && ready,
      sounding,
      run: { play: resume, pause: () => playerRef.current?.pauseVideo(), next: () => goNext(), prev: goPrev },
      moved: room.moved,
      gone: () => {
        room.forget();
        hum.forget();
      },
    },
    playing,
  );
  const mute = () => {
    if (phoneVolume && onPhone !== null) return phoneVolume.mute();
    if (vol) prevVol.current = vol;
    setVol({ set: vol ? 0 : prevVol.current });
  };
  const cycle = () => setRep((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"));
  const shuffleQ = () => setShf((s) => !s);
  const next = () => goNext();
  useEffect(() => {
    if (!cfg.puff && view === "puff") setView("home");
  }, [cfg.puff, view]);
  const openChat = () => {
    if (!cfg.puff) return;
    setNotice("");
    if (shrunk) shrink(false);
    go("puff");
    // On a phone the keyboard would cover half the chat before anything is read.
    if (!phone) requestAnimationFrame(() => stack.current?.querySelector<HTMLInputElement>(".chat input")?.focus());
  };
  useJump((to) => {
    // Without Puff there is nothing to ask, so the app just opens as it was.
    if (to === "puff" && !cfg.puff) return;
    void full.leave();
    setPrefs(false);
    setInfo(null);
    setSaving(null);
    if (to === "puff") openChat();
    else open(to);
  });
  useShortcuts(cfg.keys, {
    play: togglePlay,
    next,
    prev: goPrev,
    shf: shuffleQ,
    rep: cycle,
    up: () => setVol({ delta: 5 }),
    down: () => setVol({ delta: -5 }),
    mute,
    full: () => started && full.can() && void full.toggle(),
  });
  const title = tab === "home" ? "Queue" : phone && tab === "likes" ? "Liked" : tabs.find(([id]) => id === tab)?.[1];
  const count =
    tab === "queue" || tab === "home"
      ? q.length
      : tab === "playlists"
        ? playlists.length
        : tab === "likes"
          ? likedTracks.length
          : tab === "following"
            ? artists.length
            : tab === "history"
              ? plays.length
              : null;
  const liked = !!track && isLiked(likes, track.id);

  const looksTools = looks && (
    <>
      <Tool
        name="Captions"
        icon={Captions}
        className="look"
        aria-pressed={captions}
        onClick={() => {
          relook({ captions: !captions });
          // YouTube documents no way to force captions off, and it remembers them once they were on.
          setNotice(
            captions
              ? "Captions are no longer forced on. If YouTube still shows them, turn on YouTube controls and press CC."
              : "",
          );
        }}
      />
      <Tool
        name="YouTube controls"
        icon={SlidersHorizontal}
        className="look"
        aria-pressed={controls}
        onClick={() => relook({ controls: !controls })}
      />
    </>
  );
  /** The song, with its buttons. */
  const nowTitle = (
    <div className="now-title">
      <div className="meta">
        <strong className="title" title={track?.title}>
          {track?.title ?? "Nothing playing"}
        </strong>
        <span className="by-artist">
          <span className="chan">{track?.channel ?? "Search for a song or ask Puff"}</span>
          {track?.channel && (
            <FollowButton artist={track.channel} on={!!followOf(follows, track)} busy={asking === track.id} onToggle={() => void toggleFollow(track)} />
          )}
        </span>
      </div>
      <div className="now-tools">
        {!phone && looksTools}
        {track && (
          <>
            <Tool name="Share: copy YouTube link" icon={Share2} onClick={() => void share(track)} />
            <LikeButton liked={liked} onToggle={() => toggleLike(track)} />
            {tab === "swipe" && <Tool name="Add to playlist" icon={ListPlus} onClick={() => setSaving([track])} />}
          </>
        )}
        <FullButton video={started} />
      </div>
    </div>
  );
  const seek = <Seek clock={clock} off={!track} onSeek={seekTo} />;
  const transport = (
    <div className="transport">
      <Tool name="Shuffle" icon={Shuffle} aria-pressed={shf} onClick={shuffleQ} />
      <Tool name="Previous" icon={SkipBack} disabled={!track} onClick={goPrev} />
      <Tool
        name={playing ? "Pause" : "Start"}
        icon={playing ? Pause : Play}
        className="main-play"
        disabled={!ready || !q.length}
        onClick={togglePlay}
      />
      <Tool name="Next" icon={SkipForward} disabled={!q.length} onClick={next} />
      <Tool
        name={"Repeat " + rep}
        icon={rep === "one" ? Repeat1 : Repeat}
        aria-pressed={rep !== "off"}
        onClick={cycle}
      />
    </div>
  );
  const level = (
    <div className="level">
      <Tool name={vol ? "Mute" : "Unmute"} icon={vol ? Volume2 : VolumeX} onClick={mute} />
      <Slider
        aria-label="Volume"
        min={0}
        max={100}
        value={vol}
        onChange={(ev) => setVol({ set: Number(ev.target.value) })}
      />
      <span>{vol}%</span>
      {phone && looksTools}
    </div>
  );
  /** All of them in one column: under the video in the desktop app, and at the top of Home on a phone. */
  const now = (
    <>
      {nowTitle}
      {seek}
      {transport}
      {level}
    </>
  );
  const miniButton = native ? (
    <Tool name="Mini player" icon={PictureInPicture2} onClick={() => shrink(true)} />
  ) : (
    mini.supported && (
      <Tool
        name={mini.isOpen ? "Close mini player" : "Pop out mini player"}
        icon={PictureInPicture2}
        aria-pressed={mini.isOpen}
        onClick={mini.isOpen ? mini.close : () => void mini.open()}
      />
    )
  );
  const links = (["docs", "privacy", "terms"] as const).map((to) => (
    <Link
      key={to}
      href={"/" + to}
      onClick={(ev) => {
        // A plain click opens the pop-up. Ctrl, Shift and middle clicks still open the page.
        if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
        ev.preventDefault();
        retryGuides();
        setInfo({ to });
      }}
    >
      {to === "docs" ? "Docs" : to === "privacy" ? "Privacy" : "Terms"}
    </Link>
  ));
  /** A song in Search, Likes and History. */
  const song = (t: Track, note?: string, corner?: ReactNode, acts = songs) =>
    phone ? (
      <PhoneSong t={t} note={note} corner={corner} songs={acts} />
    ) : (
      <TrackRow t={t} note={note} corner={corner}>
        <SongActs t={t} {...acts} />
      </TrackRow>
    );
  const parts = partsOf(view, started, !!track);
  const following = nextIndex({ length: q.length, index: cur, shuffle: false, repeat: rep === "one" ? "all" : rep });
  /** What is around a song on the swipe page. The line above shows on the last song only, where up leads nowhere. */
  const isLast = !shf && following === null;
  const earlier = isLast ? prevIndex(history.current, q.length, cur) : null;
  const before = earlier && earlier.index !== cur ? `Before: ${q[earlier.index].title}` : null;
  // The phone's page with tiles. It is the library as a whole, or only the playlists.
  const isShelf = phone && (view === "library" || view === "playlists");
  const ask = <AskPc me={auth.usr?.id} pcs={pcs} playing={playing} />;
  const name = (
    <h2>
      {title}
      {count !== null && <small className="count">{count}</small>}
    </h2>
  );
  const heading =
    tab === "puff" || tab === "account" ? (
      name
    ) : (
      <div className="credited">
        {name}
        <Credit />
      </div>
    );

  // Windows desktop app: a see-through window shaped to the player, with Puff half above it (features/dev/shape.tsx).
  // A window that is maximized or in full screen has no room above, so it stays a plain rectangle with Puff in the bar.
  const shaped = native && popOut();
  const filled = useFull(shaped);
  const cut = shaped && !maximized && !filled;
  const lift = cut && cfg.mas.visible && cfg.puff;
  // The desktop app's small player: the whole window, shrunk by Rust (desktop/src-tauri/src/shrink.rs). Only
  // classes change, so the YouTube player stays put.
  const small = shrunk;
  const mood = chatState ?? (playing ? "listening" : "idle");
  const asPage = web && prefs;
  /** No song is started, so the video's place goes to the page: on Home on a phone and on its Swipe page without a
   *  song, everywhere on the website, and in Search in the desktop app, whose other views keep the player's buttons. */
  const alone =
    !started && !small && (phone ? (view === "home" || (view === "swipe" && !track)) && !asleep : web || tab === "search");
  const finder = !asleep && !small && (
    <FindPage
      home={phone && view === "home"}
      ready={ready}
      plays={plays}
      last={!started && track ? { track, songs: q.length } : undefined}
      onContinue={togglePlay}
      onStart={startRow}
    />
  );
  const news = notice && (
    <p className="notice" role="status">
      {notice}
    </p>
  );
  return (
    <main
      ref={shaped ? shapeTo : phone ? room.fit : web ? room.watch : undefined}
      data-page={phone ? (alone ? "find" : pageOf(view)) : undefined}
      data-alone={alone || undefined}
      data-still={(phone && still) || undefined}
      data-side={web ? (side.open ? "open" : "closed") : undefined}
      data-stack={(web && side.stacked) || undefined}
      className={"desk" + (phone ? " phone" : "") + (web ? " web" : "") + (native ? " native" : "") + (cut ? " cut" : "") + (lift ? " lift" : "")}
    >
      <div
        inert={asleep}
        className={!native ? "widget" : small ? "widget glass compact" : "widget glass"}
        {...(phone && steady)}
      >
        {cut && <TopEdge />}
        <BackPages phone={phone} view={view} onView={go} />
        {/* The window itself is not a prop: React's development build reads every prop, and reading a window that
            leads to YouTube's frame throws. */}
        {mini.win &&
          createPortal(
            <MiniPlayer
              track={cur >= 0 ? q[cur] : undefined}
              playing={playing}
              clock={clock}
              liked={cur >= 0 && q[cur] ? isLiked(likes, q[cur].id) : false}
              onToggle={togglePlay}
              onPrev={goPrev}
              onNext={() => goNext()}
              onLike={() => cur >= 0 && q[cur] && toggleLike(q[cur])}
              shuffle={shf}
              repeat={rep}
              volume={vol}
              onShuffle={shuffleQ}
              onRepeat={cycle}
              onVolume={(set) => setVol({ set })}
            />,
            mini.win.document.body,
          )}
        {phone ? (
          <TopBar view={view} video={started} onGo={open} gear={gear} settings={prefs} onSettings={() => setPrefs(!prefs)} />
        ) : web ? (
          <Sidebar
            open={side.open}
            tabs={tabs.filter(([id]) => id !== "puff" && id !== "account")}
            at={prefs ? "settings" : tabOf(view)}
            onGo={open}
            onChat={openChat}
            onSettings={() => (prefs ? closePrefs() : setPrefs(true))}
            gear={gear}
            mood={mood}
            calm={!prefs && view === "puff" && !chatStarted}
            links={links}
          />
        ) : (
          <header
            className="bar"
            onMouseDown={(ev) => grab(ev, !small)}
          >
            <Link href="/" aria-label="Jubeline home">
              <Brand />
            </Link>
            <Mascot
              open={openChat}
              hidden={tab === "puff" && !chatStarted}
              state={mood}
            />
            <div className="window-actions">
              {small ? (
                <Tool name="Open the full player" icon={Maximize2} onClick={() => shrink(false)} />
              ) : (
                <>
                  <Tool name="Minimize" icon={Minus} onClick={away.minimize} />
                  <Tool
                    name={maximized ? "Restore" : "Maximize"}
                    icon={maximized ? Copy : Square}
                    className="max"
                    onClick={toggleMaximize}
                  />
                </>
              )}
              <Tool name="Close" icon={X} onClick={() => void invoke("close")} />
            </div>
          </header>
        )}
        <div className="decks">
          {cfg.glow && track?.thumb && !alone && !small && (!phone || parts.video) && <Glow src={track.thumb} playing={playing} />}
          <section className="deck" ref={full.hold} aria-label={native ? "Player" : "Video"} hidden={alone || (phone && !parts.video)}>
            {/* The only place the video is ever drawn. YouTube's frame starts the song over when it moves to another
                parent, so all layouts, and every page of the phone, only change its size and place with CSS. */}
            {started ? (
              <div className="screen" ref={stageRef} />
            ) : phone && track ? (
              <img className="cover" src={track.thumb} alt="" />
            ) : (
              <div className="sleeve">
                <img src="/mascots/chill.webp" alt="" />
              </div>
            )}
            {native && now}
            {full.can() && (
              <FullBar
                track={track}
                notice={notice}
                playing={playing}
                ready={ready}
                songs={q.length > 0}
                seek={seek}
                onPrev={goPrev}
                onToggle={togglePlay}
                onNext={next}
              />
            )}
          </section>
          {web && !alone && (
            <NowPanel
              queue={q}
              cur={cur}
              shuffle={shf}
              ready={ready}
              onStart={playIndex}
              onQueue={() => open("queue")}
              list={started && (asPage || tab !== "queue")}
            >
              {nowTitle}
            </NowPanel>
          )}
          <section className="stack" ref={stack} aria-label={phone ? titleOf(view) : asPage ? "Settings" : web ? title : "Library"} hidden={small}>
            {web && (
              <div className="web-news">
                {news}
                {ask}
              </div>
            )}
            {asPage && <PrefPanel page beforeLeave={sync.flush} onClose={closePrefs} />}
            {native && (
              <nav aria-label="Library views">
                {tabs.filter(([id]) => cfg.puff || id !== "puff").map(([id, name, icon]) => (
                  <Tool
                    key={id}
                    name={name}
                    icon={icon}
                    aria-pressed={tab === id}
                    onClick={() => open(id)}
                  />
                ))}
              </nav>
            )}
            {/* Above the part that scrolls, so they stay in place. */}
            {phone && pageOf(view) === "library" && !(opened.open && isShelf) && <Chips view={view} onGo={open} />}
            <div ref={phone ? sheet.fit : undefined} className={tab === "puff" ? "stack-body flush" : "stack-body"} tabIndex={native ? undefined : -1} hidden={asPage}>
              {/* Hidden by styles/phone.css where there is one position only. */}
              {phone && tab === "home" && <Grip sheet={sheet} />}
              <div className="ph-news">
                {!asleep && <UpdateNote />}
                {!phone && heading}
                {!web && news}
              </div>
              {tab === "home" && (alone ? finder : <section className="ph-now" aria-label="Player">{now}</section>)}
              {/* The other pages of a phone have their name in the top bar. */}
              {phone && count !== null && !isShelf && !alone && heading}

              <div className="chat-wrap" hidden={tab !== "puff"}>
                <PuffChat
                  getContext={puffContext}
                  getLibrary={(msg) =>
                    !msg || aboutMine(msg, playlists.map((p) => p.name)) ? library(msg, likes, plays, playlists) : undefined
                  }
                  has={{ likes: likedTracks.length > 0, next: cur >= 0 && cur < q.length - 1 }}
                  onActions={runActions}
                  mood={mood}
                  onState={setChatState}
                  onStarted={setChatStarted}
                  savePlaylist={(d) => {
                    const r = addNewList(allPlaylists, d.name, d.tracks);
                    setPlaylists((all) => [...all, r.made]);
                    return r.made.name;
                  }}
                  open={tab === "puff" && !small && !asPage}
                  duck={(on) => {
                    ducked.current = on;
                    playerRef.current?.setVolume(duckedVolume(live.current.loud, on));
                  }}
                />
              </div>

              {tab === "account" && (
                <AccountPanel
                  auth={auth}
                  sync={sync.status}
                  onSyncNow={() => void sync.syncNow()}
                  onSignOut={() => void signOut()}
                  remote={remote}
                  pcs={pcs}
                  playing={playing}
                  mini={
                    native
                      ? { supported: true, open: false, error: "", onOpen: () => shrink(true), onClose: () => {} }
                      : {
                          supported: mini.supported,
                          open: mini.isOpen,
                          error: mini.error,
                          onOpen: () => void mini.open(),
                          onClose: mini.close,
                        }
                  }
                />
              )}
              {tab === "account" && <InstallCard />}
              {!native && tab === "account" && (
                <footer className="card ph-links">
                  <h3>About</h3>
                  {phone && <Link href="/">About Jubeline</Link>}
                  {links}
                </footer>
              )}

              {tab === "likes" && (
                <div className="panel">
                  {likedTracks.length === 0 ? (
                    <p className="hint">No likes yet. Tap Like under the player.</p>
                  ) : (
                    <>
                      <div className="row">
                        <button
                          type="button"
                          className="btn solid"
                          onClick={() => playAll(likedTracks)}
                          disabled={!ready}
                        >
                          Start all
                        </button>
                        <button type="button" className="btn" onClick={() => addToQueue(likedTracks)}>
                          Add all to queue
                        </button>
                        {phone && (
                          <button type="button" className="btn" onClick={() => playAll(likedTracks, "swipe")} disabled={!ready}>
                            Swipe
                          </button>
                        )}
                      </div>
                      <Songs items={likedTracks}>
                        {(t) => (
                          <li key={t.id}>
                            {song(t, undefined, <Tool name="Unlike" icon={ThumbsUp} className="unlike" onClick={() => toggleLike(t)} />)}
                          </li>
                        )}
                      </Songs>
                    </>
                  )}
                </div>
              )}

              {tab === "following" && (
                <FollowingPage
                  list={artists}
                  ready={ready}
                  row={song}
                  start={playAll}
                  add={addToQueue}
                  onNews={(news) => setFollows((l) => rename(l, news))}
                  unfollow={(f) => {
                    setFollows((l) => setFollow(l, f.id, false));
                    setNotice(`You don’t follow ${f.name || "this artist"} anymore.`);
                  }}
                  search={() => open("search")}
                  seek={(name, topicId) => void artistsOwn.start(name, topicId)}
                />
              )}

              {tab === "history" && (
                <div className="panel">
                  {plays.length === 0 ? (
                    <p className="hint">Songs you start show up here.</p>
                  ) : (
                    <Songs items={plays}>
                      {(h) => (
                        <li key={`${h.track.id}-${h.at}`}>
                          {song(
                            h.track,
                            new Date(h.at).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            }),
                          )}
                        </li>
                      )}
                    </Songs>
                  )}
                </div>
              )}

              {tab === "search" && (
                <div className="panel">
                  <GuessBox
                    id={id}
                    typed={find.query}
                    quiet={find.busy || (!!found && find.query.trim() === found.query)}
                    likes={likes}
                    playlists={allPlaylists}
                    history={plays}
                    follows={follows}
                    pick={(text) => {
                      hum.cancel();
                      void find.go(text);
                    }}
                  >
                    <SearchForm
                      find={{
                        ...find,
                        run: (ev) => {
                          if (find.query.trim()) hum.cancel();
                          return find.run(ev);
                        },
                      }}
                    >
                      <HumButton hum={hum} />
                    </SearchForm>
                  </GuessBox>
                  {phone && <Credit />}
                  <HumPanel
                    hum={hum}
                    open={!small && !prefs && !info && !saving}
                    songs={songs}
                    row={(t, note, acts) => song(t, note, undefined, acts)}
                  >
                    {seeking !== null ? (
                      <Seeking label={seeking} />
                    ) : (
                      <div className="seek-results">
                        <MineFirst
                          query={find.query}
                          likes={likes}
                          playlists={allPlaylists}
                          history={plays}
                          row={song}
                          next={found?.tracks.length ? headingOf(found.kind, found.query) : undefined}
                        />
                        {!found && finder}
                        {!found && (
                          <div className="discovery">
                            <p>Paste a video or playlist link to add music without using a search.</p>
                            <button type="button" onClick={openChat}>
                              <Icn icon={MessageCircle} /> Ask Puff
                            </button>
                          </div>
                        )}
                        {remaining !== null && <p className="hint">{remaining} searches left today</p>}

                        {found && found.kind !== "search" && found.tracks.length > 0 && (
                          <div className="row">
                            <button type="button" className="btn solid" onClick={() => playAll(found.tracks)}>
                              Start all ({found.tracks.length})
                            </button>
                            <button type="button" className="btn" onClick={() => addToQueue(found.tracks)}>
                              Add all to queue
                            </button>
                          </div>
                        )}

                        <ul className="list">
                          {found?.tracks.map((t, i) => (
                            <li key={`${t.id}-${i}`}>{song(t)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </HumPanel>
                </div>
              )}

              {(tab === "queue" || (tab === "home" && !alone)) && (
                <div className="panel">
                  {tab === "queue" && (
                    <Finder
                      label="Find songs for the queue"
                      notify={setNotice}
                      all={(tracks) => (
                        <button type="button" className="btn solid" onClick={() => addToQueue(tracks)}>
                          Add all ({tracks.length})
                        </button>
                      )}
                    >
                      {(t) => (
                        <>
                          <button
                            type="button"
                            className="btn solid"
                            onClick={() => playNow(t)}
                            disabled={!ready}
                            aria-label={`Start ${t.title}`}
                          >
                            Start
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => addToQueue([t])}
                            aria-label={`Add to queue: ${t.title}`}
                          >
                            Add to queue
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              queueNext(t);
                              setNotice(rep === "one" ? "Added. Repeat one is on, so tap Next to start it." : "Added. It starts next.");
                            }}
                            aria-label={`Start next: ${t.title}`}
                          >
                            Start next
                          </button>
                        </>
                      )}
                    </Finder>
                  )}
                  {q.length === 0 ? (
                    <p className="hint">The queue is empty. Search to add songs.</p>
                  ) : (
                    <>
                      <div className="row">
                        <button type="button" className="btn" onClick={clearQueue}>
                          Clear queue
                        </button>
                        <button type="button" className="btn" onClick={() => setSaving(q)}>
                          Save as playlist
                        </button>
                      </div>
                      {phone ? (
                        <PhoneSortable
                          tracks={q}
                          cur={cur}
                          ready={ready}
                          onStart={playIndex}
                          onMove={shift}
                          onRemove={dropFromQueue}
                          onSave={songs.save}
                        />
                      ) : (
                        <ul className="list">
                          {q.map((t, i) => (
                            <li key={`${t.id}-${i}`} className={i === cur ? "cur" : ""}>
                              <TrackRow t={t}>
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => playIndex(i)}
                                  disabled={!ready}
                                  aria-label={`Start ${t.title}`}
                                >
                                  Start
                                </button>
                                <button
                                  type="button"
                                  className="btn sq"
                                  onClick={() => shift(i, i - 1)}
                                  disabled={i === 0}
                                  aria-label="Move up"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  className="btn sq"
                                  onClick={() => shift(i, i + 1)}
                                  disabled={i === q.length - 1}
                                  aria-label="Move down"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className="btn sq"
                                  onClick={() => setSaving([t])}
                                  aria-label={`Add to playlist: ${t.title}`}
                                  title="Add to playlist"
                                >
                                  <Icn icon={ListPlus} size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="btn sq"
                                  onClick={() => dropFromQueue(i)}
                                  aria-label="Remove"
                                >
                                  ✕
                                </button>
                              </TrackRow>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}

              {phone && tab === "swipe" &&
                (track ? (
                  <SwipePage
                    id={track.id}
                    before={before}
                    next={isLast ? null : shf ? "random" : q[following!]}
                    onGo={(way) => (way === "next" ? goNext() : goBack())}
                    onFind={() => open("search")}
                  >
                    {nowTitle}
                    {seek}
                    {transport}
                  </SwipePage>
                ) : (
                  <div className="ph-none">
                    <p className="hint">Nothing to swipe yet.</p>
                    <div className="ph-none-acts">
                      {cfg.puff && (
                        <button type="button" className="btn" onClick={openChat}>
                          <Icn icon={MessageCircle} /> Ask Puff
                        </button>
                      )}
                      <button type="button" className="btn solid" onClick={() => open("search")}>
                        Search
                      </button>
                    </div>
                  </div>
                ))}

              {isShelf && (
                <PhoneLibrary
                  view={view === "library" ? "library" : "playlists"}
                  lists={playlists}
                  counts={{ likes: likedTracks.length, following: artists.length, history: plays.length, queue: q.length }}
                  opened={opened}
                  onOpen={(next) => {
                    bar.show();
                    setOpened(next);
                  }}
                  onGo={open}
                  ready={ready}
                  update={setPlaylists}
                  start={playAll}
                  startOne={playNow}
                  add={addToQueue}
                  notify={setNotice}
                />
              )}
              {!phone && tab === "playlists" && (
                <Lists
                  q={q}
                  lists={playlists}
                  ready={ready}
                  update={setPlaylists}
                  start={playAll}
                  startOne={playNow}
                  add={addToQueue}
                  save={setSaving}
                  notify={setNotice}
                />
              )}
              {isShelf && <Credit />}
              {saving && (
                <Picker
                  tracks={saving}
                  lists={playlists}
                  update={setPlaylists}
                  notify={setNotice}
                  onClose={() => setSaving(null)}
                />
              )}
            </div>
            {native && (
              <footer className="player-foot">
                {links}
                {miniButton}
                <button
                  className="tool gear"
                  type="button"
                  ref={gear}
                  aria-label="Settings"
                  aria-expanded={prefs}
                  onClick={() => setPrefs(!prefs)}
                >
                  <Icn icon={Settings} />
                </button>
              </footer>
            )}
          </section>
        </div>
        {web && <PlayBar track={track} transport={transport} seek={seek} level={level} mini={miniButton} />}
        {phone && track && parts.mini && (
          <MiniBar
            bar={bar}
            track={track}
            playing={playing}
            ready={ready}
            onOpen={() => open("home")}
            onPrev={goPrev}
            onToggle={togglePlay}
            onNext={next}
          />
        )}
        {phone && ask}
        {phone && (
          <BottomBar
            view={view}
            onGo={(to) => (to === "swipe" ? openSwipe() : open(to))}
            onChat={openChat}
            mood={mood}
            calm={view === "puff" && !chatStarted}
          />
        )}
        {info && (
          <Suspense fallback={null}>
            <Info page={info} onPage={setInfo} onClose={() => setInfo(null)} onSettings={() => setPrefs(true)}
              onAccount={() => open("account")}
            />
          </Suspense>
        )}
        {artistsOwn.seek && (
          <OwnChannel
            seek={artistsOwn.seek}
            onClose={artistsOwn.close}
            onFollow={(t) => {
              const { from } = artistsOwn.seek!;
              artistsOwn.close();
              followNow(t, from);
            }}
            onSearch={() => {
              find.setQuery(artistsOwn.seek!.artist);
              artistsOwn.close();
              open("search");
            }}
          />
        )}
        {keeping && <KeepFollows artist={keeping} auth={auth} onClose={() => setKeeping("")} />}
        {prefs && !web && (
          <div
            className="prefs-scrim"
            onPointerDown={(ev) => {
              if (ev.target === ev.currentTarget) closePrefs();
            }}
          >
            <BackStep onBack={closePrefs} />
            <PrefPanel beforeLeave={sync.flush} onClose={closePrefs} />
          </div>
        )}
      </div>
      {native && !small && ask}
      {asleep && (step ? <Welcome step={step} auth={auth} /> : <AgreeOver />)}
    </main>
  );
}

/** Loaded when a pop-up is first opened, so the player itself stays light. */
const Info = lazy(() => import("@/features/info/popup"));
