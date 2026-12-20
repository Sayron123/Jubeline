"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/auth";
import { getSupabase } from "@/features/auth/supabase";
import { desktop, invoke } from "@/features/dev/bridge";
import { info } from "@/features/dev/info";
import { loadPrefs } from "@/features/mas/prefs";
import { defaults, type Cfg } from "./cfg";
import { clean, portable } from "./safe";

type Row = { owner: string; cfg: Cfg; stamp: number };
type State = {
  cfg: Cfg;
  setCfg: (patch: Partial<Cfg>) => void;
  dev: string;
  status: string;
  pinErr: boolean;
};

const Context = createContext<State | null>(null);

export function useCfg() {
  const state = useContext(Context);
  if (!state) throw new Error("Missing settings provider.");
  return state;
}

export function cacheKey(owner: string) {
  return "jubeline:settings:" + owner;
}

function read(owner: string): Row {
  try {
    const data = JSON.parse(localStorage.getItem(cacheKey(owner)) ?? "null");
    if (data?.cfg && Number.isSafeInteger(data.stamp)) return { owner, cfg: clean(data.cfg), stamp: data.stamp };
  } catch {}
  return { owner, cfg: { ...defaults, mas: loadPrefs() }, stamp: 0 };
}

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

  useEffect(() => {
    if (!owner) return;
    setRow(read(owner));
    setDev("");
    setStatus(owner === "guest" ? "On this device" : "Syncing…");
    function changed(ev: StorageEvent) {
      if (ev.key === cacheKey(owner) && ev.newValue) setRow(read(owner));
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [owner]);

  const setCfg = useCallback(
    (patch: Partial<Cfg>) => {
      if (owner && owner !== "guest") setStatus("Syncing…");
      setRow((prev) => {
        if (!owner || prev.owner !== owner) return prev;
        const share = portable(prev.cfg);
        const stamp = Object.keys(patch).some((key) => key in share)
          ? Math.max(Date.now(), prev.stamp + 1)
          : prev.stamp;
        return { owner, cfg: clean({ ...prev.cfg, ...patch }), stamp };
      });
    },
    [owner],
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
        const { error: err, data } = await client
          .rpc("sync_settings", {
            p_usr: owner,
            p_cfg: portable(cfg),
            p_stamp: row.stamp,
            p_name: name,
            p_platform: platform,
          })
          .abortSignal(AbortSignal.timeout(10000));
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
          (row.stamp === 0 && JSON.stringify(portable(data.cfg)) !== JSON.stringify(portable(cfg)))
        ) {
          setRow((prev) =>
            prev.owner === owner && prev.stamp <= data.stamp
              ? { owner, cfg: { ...prev.cfg, ...portable(data.cfg) }, stamp: data.stamp }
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

  useEffect(() => {
    const root = document.documentElement;
    const light = matchMedia("(prefers-color-scheme: light)");
    function apply() {
      root.dataset.theme = cfg.thm === "system" ? (light.matches ? "light" : "dark") : cfg.thm;
      root.style.setProperty("--accent", cfg.accent);
      root.style.setProperty("--strength", String(cfg.glass / 100));
    }
    apply();
    light.addEventListener("change", apply);
    return () => light.removeEventListener("change", apply);
  }, [cfg.thm, cfg.accent, cfg.glass]);

  useEffect(() => {
    if (!ready || !desktop()) return;
    let live = true;
    setPinErr(false);
    invoke("pin", { on: cfg.top }).catch(() => {
      if (live) setPinErr(true);
    });
    return () => {
      live = false;
    };
  }, [ready, cfg.top]);

  return (
    <Context.Provider value={{ cfg, setCfg, dev, status: blocked ? "Local storage blocked" : status, pinErr }}>
      {children}
    </Context.Provider>
  );
}
