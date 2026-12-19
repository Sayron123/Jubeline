"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { authHeaders } from "@/lib/authFetch";
import { fmtTime } from "@/lib/format";
import { claimPairCode, pairedOwner } from "@/lib/pairing";
import { CHANNEL_PREFIX, parseState, pcOffline, type RemoteCmd, type RemoteState } from "@/lib/remoteProtocol";
import { getSupabase } from "@/lib/supabase";
import type { Track } from "@/lib/types";
import { useAuth } from "@/lib/useAuth";
import SignInForm, { NewPasswordForm } from "./SignInForm";

type LinkState = "connecting" | "on" | "error";

export default function RemoteApp() {
  const auth = useAuth();
  const [owner, setOwner] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Who is the PC? Same Google login: that account. Guest: whoever the code paired with.
  useEffect(() => {
    const sb = getSupabase();
    if (!auth.ready) return;
    if (!sb || !auth.session) {
      setOwner(null);
      setChecking(false);
      return;
    }
    const me = auth.session.user;
    if (!me.is_anonymous) {
      setOwner(me.id);
      setChecking(false);
      return;
    }
    let live = true;
    pairedOwner(sb, me.id)
      .then((o) => live && setOwner(o))
      .catch(() => {})
      .finally(() => live && setChecking(false));
    return () => {
      live = false;
    };
  }, [auth.ready, auth.session]);

  const pair = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    setMsg("");
    try {
      let { data } = await sb.auth.getSession();
      if (!data.session) {
        const r = await sb.auth.signInAnonymously();
        if (r.error) {
          setMsg(r.error.message.toLowerCase().includes("anonymous") ? "Code pairing is not turned on (Anonymous sign-ins)." : r.error.message);
          return;
        }
        data = { session: r.data.session };
      }
      const r = await claimPairCode(sb, code);
      if ("error" in r) setMsg(r.error);
      else setOwner(r.owner);
    } catch {
      setMsg("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    await auth.signOut();
    setOwner(null);
  };

  if (!auth.ready || checking) return <Shell><p className="hint">Loading…</p></Shell>;

  if (!auth.configured) {
    return (
      <Shell>
        <p className="notice">Remote needs Supabase. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then redeploy.</p>
      </Shell>
    );
  }

  if (!owner) {
    return (
      <Shell>
        <section className="side panel" aria-label="Connect">
          <h2 className="r-h">Connect to your PC</h2>
          {auth.recovering && <NewPasswordForm auth={auth} />}
          <SignInForm auth={auth} />
          <p className="hint">Use the same account as on your PC.</p>
          <hr className="r-hr" />
          <form onSubmit={pair} className="panel">
            <label htmlFor="code">Or enter the code shown on your PC</label>
            <div className="row">
              <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="8-character code" autoComplete="off" autoCapitalize="characters" maxLength={12} inputMode="text" />
              <button type="submit" className="btn solid" disabled={busy || code.trim().length < 6}>
                {busy ? "…" : "Pair"}
              </button>
            </div>
          </form>
          {msg && <p className="notice" role="status">{msg}</p>}
        </section>
      </Shell>
    );
  }

  return (
    <Shell>
      <Controller owner={owner} />
      <p className="hint r-foot">
        <button type="button" className="btn" onClick={forget}>
          Sign out of this phone
        </button>
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="app remote">
      <header className="top">
        <h1>Jubeline</h1>
        <p>Remote</p>
      </header>
      {children}
    </main>
  );
}

function Controller({ owner }: { owner: string }) {
  const [link, setLink] = useState<LinkState>("connecting");
  const [state, setState] = useState<RemoteState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pcHere, setPcHere] = useState(false);
  const [seeking, setSeeking] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Track[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const chan = useRef<RealtimeChannel | null>(null);
  const lastAt = useRef<number | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let dead = false;
    const id = Math.random().toString(36).slice(2, 10);
    const ch = sb.channel(CHANNEL_PREFIX + owner, {
      config: { private: true, broadcast: { self: false, ack: false }, presence: { key: `phone-${id}` } },
    });
    chan.current = ch;
    ch.on("broadcast", { event: "state" }, ({ payload }) => {
      const s = parseState(payload);
      if (!s) return;
      lastAt.current = s.at;
      setState(s);
    });
    ch.on("presence", { event: "sync" }, () => {
      setPcHere(Object.keys(ch.presenceState()).some((k) => k.startsWith("pc-")));
    });
    void (async () => {
      try {
        await sb.realtime.setAuth();
      } catch {}
      if (dead) return;
      ch.subscribe((status) => {
        if (dead) return;
        if (status === "SUBSCRIBED") {
          setLink("on");
          void ch.track({ role: "phone" });
          void ch.send({ type: "broadcast", event: "cmd", payload: { t: "hello" } });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLink("error");
      });
    })();
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => {
      dead = true;
      clearInterval(tick);
      chan.current = null;
      void sb.removeChannel(ch);
    };
  }, [owner]);

  const send = useCallback((cmd: RemoteCmd) => {
    void chan.current?.send({ type: "broadcast", event: "cmd", payload: cmd });
  }, []);

  // Ask again if the PC joined after the phone did.
  useEffect(() => {
    if (pcHere && lastAt.current === null) send({ t: "hello" });
  }, [pcHere, send]);

  const offline = link !== "on" || pcOffline(lastAt.current, now);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2 || busy) return;
    setBusy(true);
    setNote("");
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { headers: await authHeaders() });
      const body = await res.json();
      if (!res.ok) {
        setFound([]);
        setNote(body.message ?? "Search failed.");
      } else {
        setFound(body.results as Track[]);
        if ((body.results as Track[]).length === 0) setNote("No songs found.");
      }
    } catch {
      setNote("You look offline.");
    } finally {
      setBusy(false);
    }
  };

  const s = state;
  const shown = seeking ?? s?.time ?? 0;
  const dur = Math.max(1, s?.duration ?? 0);

  return (
    <div className="layout r-layout">
      <section className="now" aria-label="Now playing">
        <p className={offline ? "r-status off" : "r-status on"} role="status">
          {link === "error" ? "Can't reach Supabase. Retrying…" : link === "connecting" ? "Connecting…" : offline ? "PC is offline" : "PC is online"}
        </p>

        <div className="r-art">
          {s?.track?.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.track.thumb} alt="" />
          ) : (
            <div className="r-art-empty" />
          )}
        </div>
        <div className="meta">
          <strong className="title">{s?.track?.title ?? "Nothing playing"}</strong>
          <span className="chan">{s?.track?.channel ?? (offline ? "Open Jubeline on your PC" : "Pick a song below")}</span>
        </div>

        <div className="seek">
          <span>{fmtTime(shown)}</span>
          <input
            type="range"
            aria-label="Seek"
            min={0}
            max={Math.floor(dur)}
            value={Math.min(Math.floor(shown), Math.floor(dur))}
            onChange={(e) => setSeeking(Number(e.target.value))}
            onPointerUp={() => {
              if (seeking !== null) send({ t: "seek", to: seeking });
              setSeeking(null);
            }}
            onKeyUp={() => {
              if (seeking !== null) send({ t: "seek", to: seeking });
              setSeeking(null);
            }}
            disabled={offline || !s?.track}
          />
          <span>{fmtTime(s?.duration ?? 0)}</span>
        </div>

        <div className="controls">
          <button type="button" className={s?.shuffle ? "ico on" : "ico"} disabled={offline} onClick={() => send({ t: "shuffle", on: !s?.shuffle })}>
            Shuffle
          </button>
          <button type="button" className="ico" disabled={offline} onClick={() => send({ t: "prev" })} aria-label="Previous">
            ⏮
          </button>
          <button type="button" className="play" disabled={offline} onClick={() => send({ t: "toggle" })} aria-label={s?.playing ? "Pause" : "Play"}>
            {s?.playing ? "⏸" : "▶"}
          </button>
          <button type="button" className="ico" disabled={offline} onClick={() => send({ t: "next" })} aria-label="Next">
            ⏭
          </button>
          <button
            type="button"
            className={s && s.repeat !== "off" ? "ico on" : "ico"}
            disabled={offline}
            onClick={() => send({ t: "repeat", mode: s?.repeat === "off" || !s ? "all" : s.repeat === "all" ? "one" : "off" })}
          >
            Repeat {s?.repeat ?? "off"}
          </button>
        </div>

        <label className="vol">
          <span>Volume</span>
          <input type="range" min={0} max={100} value={s?.volume ?? 0} disabled={offline} onChange={(e) => { const v = Number(e.target.value); setState((p) => (p ? { ...p, volume: v } : p)); send({ t: "volume", set: v }); }} aria-label="Volume" />
        </label>
      </section>

      <section className="side" aria-label="Search and queue">
        <form onSubmit={search} className="row">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a song" aria-label="Search" maxLength={100} />
          <button type="submit" className="btn solid" disabled={busy}>
            {busy ? "…" : "Go"}
          </button>
        </form>
        {note && <p className="notice" role="status">{note}</p>}
        <ul className="list">
          {found.map((t) => (
            <li key={t.id}>
              <Row t={t}>
                <button type="button" className="btn solid" disabled={offline} onClick={() => send({ t: "play", track: t })}>Play</button>
                <button type="button" className="btn" disabled={offline} onClick={() => { send({ t: "queue", track: t }); setNote(`Queued ${t.title}`); }}>Add</button>
              </Row>
            </li>
          ))}
        </ul>

        {s && s.queueLength > 0 && (
          <>
            <h2 className="r-h">Queue ({s.queueLength})</h2>
            <ul className="list">
              {s.queue.map((t, k) => {
                const idx = Math.max(0, s.current) + k;
                return (
                  <li key={`${t.id}-${idx}`} className={idx === s.current ? "cur" : ""}>
                    <Row t={t}>
                      <button type="button" className="btn" disabled={offline} onClick={() => send({ t: "playIndex", i: idx })}>Play</button>
                    </Row>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function Row({ t, children }: { t: Track; children: React.ReactNode }) {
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
