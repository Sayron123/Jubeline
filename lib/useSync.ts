"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeHistory, mergeLikes, mergePlaylists } from "./merge";
import { getSupabase } from "./supabase";
import { fetchRemote, pushHistory, pushLikes, pushPlaylists } from "./sync";
import type { HistoryItem, Like, Playlist } from "./types";


export type SyncStatus = "off" | "syncing" | "synced" | "offline";

type Library = { playlists: Playlist[]; likes: Like[]; history: HistoryItem[] };

type Opts = {
  userId: string | null;
  /** false until localStorage has been read, so an empty first render never overwrites the server */
  hydrated: boolean;
  library: Library;
  /** Called with the merged library after a pull. */
  apply: (merged: Library) => void;
};

const hkey = (h: HistoryItem) => `${h.track.id}@${h.at}`;
export const OWNER_KEY = "jubeline:sync-owner";
const TIMEOUT_MS = 10_000;
const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), TIMEOUT_MS))]);

/**
 * Keeps playlists, likes and history in step with Supabase. localStorage stays the
 * source of truth on the device: if Supabase is paused or unreachable, everything
 * keeps working and the changes upload the next time it answers.
 */
export function useSync({ userId, hydrated, library, apply }: Opts) {
  const [status, setStatus] = useState<SyncStatus>("off");
  const lib = useRef(library);
  lib.current = library;
  const applyRef = useRef(apply);
  applyRef.current = apply;

  // What the server is known to hold (stamp per item), so only changes are sent.
  const pushedPl = useRef(new Map<string, number>());
  const pushedLk = useRef(new Map<string, number>());
  const pushedHist = useRef(new Set<string>());
  const pulled = useRef<string | null>(null);
  const busy = useRef(false);
  const lastPull = useRef(0);

  /** Resolves true when nothing is left waiting to upload. */
  const pushPending = useCallback(async (): Promise<boolean> => {
    const sb = getSupabase();
    if (!sb || !userId || pulled.current !== userId || busy.current) return false;
    const { playlists, likes, history } = lib.current;
    const pl = playlists.filter((p) => !pushedPl.current.has(p.id) || (pushedPl.current.get(p.id) as number) < (p.updatedAt ?? 0));
    const lk = likes.filter((l) => !pushedLk.current.has(l.track.id) || (pushedLk.current.get(l.track.id) as number) < l.updatedAt);
    const hs = history.filter((h) => !pushedHist.current.has(hkey(h)));
    if (pl.length + lk.length + hs.length === 0) return true;
    busy.current = true;
    setStatus("syncing");
    try {
      await withTimeout(Promise.all([pushPlaylists(sb, pl), pushLikes(sb, lk), pushHistory(sb, hs)]));
      for (const p of pl) pushedPl.current.set(p.id, p.updatedAt ?? 0);
      for (const l of lk) pushedLk.current.set(l.track.id, l.updatedAt);
      for (const h of hs) pushedHist.current.add(hkey(h));
      setStatus("synced");
      return true;
    } catch {
      setStatus("offline");
      return false;
    } finally {
      busy.current = false;
    }
  }, [userId]);

  const pull = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId || !hydrated || busy.current) return;
    busy.current = true;
    setStatus("syncing");
    try {
      const remote = await withTimeout(fetchRemote(sb));
      // A different person signed in on this device: start from their own library,
      // never mix the previous person's playlists into it.
      let prev: string | null = null;
      try {
        prev = localStorage.getItem(OWNER_KEY);
      } catch {}
      const cur: Library = prev && prev !== userId ? { playlists: [], likes: [], history: [] } : lib.current;
      const merged: Library = {
        playlists: mergePlaylists(cur.playlists, remote.playlists),
        likes: mergeLikes(cur.likes, remote.likes),
        history: mergeHistory(cur.history, remote.history),
      };
      // Everything the server already has counts as pushed.
      pushedPl.current = new Map(remote.playlists.map((p) => [p.id, p.updatedAt ?? 0]));
      pushedLk.current = new Map(remote.likes.map((l) => [l.track.id, l.updatedAt]));
      pushedHist.current = new Set(remote.history.map(hkey));
      pulled.current = userId;
      try {
        localStorage.setItem(OWNER_KEY, userId);
      } catch {}
      lastPull.current = Date.now();
      lib.current = merged;
      applyRef.current(merged);
      setStatus("synced");
    } catch {
      setStatus("offline");
    } finally {
      busy.current = false;
    }
    void pushPending();
  }, [userId, hydrated, pushPending]);

  // Signed in (or out): pull and merge.
  useEffect(() => {
    if (!userId) {
      pulled.current = null;
      setStatus("off");
      return;
    }
    if (hydrated) void pull();
  }, [userId, hydrated, pull]);

  // Changes go up after a short pause.
  useEffect(() => {
    if (!userId || !hydrated) return;
    const t = setTimeout(() => void pushPending(), 1500);
    return () => clearTimeout(t);
  }, [userId, hydrated, library.playlists, library.likes, library.history, pushPending]);

  // Come back to the tab, regain network, or wait a while: try again.
  useEffect(() => {
    if (!userId) return;
    const retry = () => {
      if (pulled.current !== userId || Date.now() - lastPull.current > 60_000) void pull();
      else void pushPending();
    };
    const onVis = () => document.visibilityState === "visible" && retry();
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVis);
    const iv = setInterval(retry, 60_000);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(iv);
    };
  }, [userId, pull, pushPending]);

  return { status, syncNow: pull, flush: pushPending };
}
