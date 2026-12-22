"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/features/auth/auth";
import { getSupabase } from "@/features/auth/supabase";
import { desktop, invoke } from "@/features/dev/bridge";
import { info } from "@/features/dev/info";
import { loadPrefs } from "@/features/mas/prefs";
import { tone } from "@/shared/lib/sky";
import { cacheKey, defaults, type Cfg } from "./cfg";
import { clean, merge, portable } from "./safe";

type Row = { owner: string; cfg: Cfg; stamp: number };
type State = {
  cfg: Cfg;
  setCfg: (patch: Partial<Cfg>) => void;
  dev: string;
  status: string;
  pinErr: boolean;
  /** The theme in use, with "system" already resolved. */
  light: boolean;
  /** The background colors as drawn, fitted to the theme. `cfg.sky` holds the ones the user picked. */
  sky: ReturnType<typeof tone>;
};

const Context = createContext<State | null>(null);

export function useCfg() {
  const state = useContext(Context);
  if (!state) throw new Error("Missing settings provider.");
  return state;
}

function read(owner: string): Row {
  try {
    const data = JSON.parse(localStorage.getItem(cacheKey(owner)) ?? "null");
    if (data?.cfg && Number.isSafeInteger(data.stamp)) return { owner, cfg: clean(data.cfg), stamp: data.stamp };
  } catch {}
  return { owner, cfg: clean({ mas: loadPrefs() }), stamp: 0 };
}

const LIGHT = "(prefers-color-scheme: light)";
function watchLight(update: () => void) {
  const media = matchMedia(LIGHT);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

/** Postgres check_violation: the database has not had the settings_sky migration yet. */
const REJECTED = "23514";

export function Prefs({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const owner = auth.ready ? (auth.usr?.id ?? "guest") : "";
  const token = auth.ses?.access_token;
  const [row, setRow] = useState<Row>({ owner: "", cfg: defaults, stamp: 0 });
  const [dev, setDev] = useState("");
  const [status, setStatus] = useState("");
  const [pinErr, setPinErr] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const ready = !!owner && row.owner === owner;
  const cfg = ready ? row.cfg : defaults;

  /** Keeps the desktop window on top, or lets it go. Does nothing in a browser. */
  const pin = useCallback((on: boolean) => {
    if (!desktop()) return;
    setPinErr(false);
    invoke("pin", { on }).catch(() => setPinErr(true));
  }, []);

  useEffect(() => {
    if (!owner) return;
    const saved = read(owner);
    setRow(saved);
    pin(saved.cfg.top);
    setDev("");
    setStatus(owner === "guest" ? "On this device" : "Syncing…");
    function changed(ev: StorageEvent) {
      if (ev.key !== cacheKey(owner) || !ev.newValue) return;
      const next = read(owner);
      setRow(next);
      pin(next.cfg.top);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [owner, pin]);

  const setCfg = useCallback(
    (patch: Partial<Cfg>) => {
      if (owner && owner !== "guest") setStatus("Syncing…");
      if (owner && patch.top !== undefined) pin(patch.top);
      setRow((prev) => {
        if (!owner || prev.owner !== owner) return prev;
        const share = portable(prev.cfg);
        const stamp = Object.keys(patch).some((key) => key in share)
          ? Math.max(Date.now(), prev.stamp + 1)
          : prev.stamp;
        return { owner, cfg: clean({ ...prev.cfg, ...patch }), stamp };
      });
    },
    [owner, pin],
  );

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(cacheKey(owner), JSON.stringify({ cfg, stamp: row.stamp }));
      setBlocked(false);
    } catch {
      setBlocked(true);
    }
  }, [ready, owner, cfg, row.stamp]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !ready || owner === "guest") return;
    const client = sb;
    let live = true;
    let busy = false;
    async function sync() {
      if (busy) return;
      busy = true;
      try {
        const { name, platform } = info();
        const send = (p_cfg: object) =>
          client
            .rpc("sync_settings", { p_usr: owner, p_cfg, p_stamp: row.stamp, p_name: name, p_platform: platform })
            .abortSignal(AbortSignal.timeout(10000));
        const { sky: _, ...rest } = portable(cfg);
        let { error: err, data } = await send(portable(cfg));
        // Until the migration runs the colors stay on this device. Everything else must keep syncing.
        if (err?.code === REJECTED) ({ error: err, data } = await send(rest));
        if (!live) return;
        if (err) throw err;
        if (!data) {
          const ses = await client.auth.getSession();
          if (live && token && ses.data.session?.access_token === token) await client.auth.signOut({ scope: "local" });
          return;
        }
        setDev(data.dev);
        setStatus("Synced");
        if (
          data.stamp > row.stamp ||
          (row.stamp === 0 && JSON.stringify(portable(merge(cfg, data.cfg))) !== JSON.stringify(portable(cfg)))
        ) {
          setRow((prev) =>
            prev.owner === owner && prev.stamp <= data.stamp
              ? { owner, cfg: merge(prev.cfg, data.cfg), stamp: data.stamp }
              : prev,
          );
        }
      } catch {
        if (live) setStatus("Sync unavailable");
      } finally {
        busy = false;
      }
    }
    function retry() {
      if (!document.hidden) void sync();
    }
    const start = setTimeout(sync, 350);
    const timer = setInterval(retry, 60000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      live = false;
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [ready, owner, cfg, row.stamp, token]);

  const { light, sky, dress } = useLook(cfg);
  return (
    <Context.Provider
      value={{ cfg, setCfg, dev, status: blocked ? "Local storage blocked" : status, pinErr, light, sky }}
    >
      <i hidden ref={dress} />
      {children}
    </Context.Provider>
  );
}

/** The theme and background colors of `cfg`, and a ref callback that puts them on <html>. */
function useLook(cfg: Cfg) {
  const system = useSyncExternalStore(
    watchLight,
    () => matchMedia(LIGHT).matches,
    () => false,
  );
  const light = cfg.thm === "system" ? system : cfg.thm === "light";
  const sky = tone(cfg.sky, cfg.intensity, light);

  /** Puts the look on <html>, which React does not render here. Runs again when a value changes. */
  const dress = useCallback(() => {
    const root = document.documentElement;
    root.dataset.theme = light ? "light" : "dark";
    root.style.setProperty("--accent", cfg.accent);
    root.style.setProperty("--strength", String(cfg.glass / 100));
    root.style.setProperty("--sky-top", sky.top);
    root.style.setProperty("--sky-bottom", sky.bottom);
    return () => {};
  }, [light, cfg.accent, cfg.glass, sky.top, sky.bottom]);
  return { light, sky, dress };
}

const keep = () => {};

/**
 * Read-only settings for the desktop mini player window, which mirrors the main window: the main window
 * sends its settings along with the player state. No sign-in, saving or syncing runs here, so two windows
 * never write the same settings.
 */
export function MirrorPrefs({ cfg, children }: { cfg: Cfg; children: ReactNode }) {
  const { light, sky, dress } = useLook(cfg);
  return (
    <Context.Provider value={{ cfg, setCfg: keep, dev: "", status: "", pinErr: false, light, sky }}>
      <i hidden ref={dress} />
      {children}
    </Context.Provider>
  );
}
