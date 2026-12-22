"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { ListPlus, Pause, Play, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { useAuth } from "@/features/auth/auth";
import SignInForm, { NewPasswordForm } from "@/features/auth/form";
import { authHeaders } from "@/features/auth/headers";
import { getSupabase } from "@/features/auth/supabase";
import { useNow } from "@/shared/hooks/clock";
import { fmtTime } from "@/shared/lib/format";
import { live } from "@/shared/lib/live";
import { isOnline } from "@/shared/lib/problem";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { Icn } from "@/shared/ui";
import Brand from "@/shared/ui/brand";
import { parseCode } from "./code";
import { NO_LINK, remoteLink } from "./link";
import { claimPairCode, leavePc, pairedOwner } from "./pair";
import { parseState, pcOffline, type RemoteCmd, type RemoteState } from "./protocol";
import { forgetScan, useScan } from "./scan";
import { phoneStatus, type Status } from "./words";

export default function RemoteApp() {
  const auth = useAuth();
  const scanned = useScan();
  const [typed, setTyped] = useState({ over: "", text: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [claimed, setClaimed] = useState<{ me: string; owner: string } | null>(null);

  // The form shows how a sign-in is going, so it must not stay folded then.
  const news = !!auth.problem || !!auth.browser.problem || auth.browser.step !== "idle";
  const user = auth.ses?.user;
  const me = user?.id;
  const saved = useMemo(
    () =>
      live(async () => {
        const sb = getSupabase();
        return sb && me ? pairedOwner(sb, me) : { owner: null };
      }),
    [me],
  );
  const found = useSyncExternalStore(saved.subscribe, saved.get, () => undefined);

  // What was typed counts until another code is scanned.
  const text = typed.over === scanned ? typed.text : scanned;
  const code = parseCode(text);

  const pair = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || busy || !code) return;
    setBusy(true);
    setMsg("");
    const res = await claimPairCode(sb, code);
    if ("error" in res) setMsg(res.error);
    else {
      setClaimed(res);
      setTyped({ over: "", text: "" });
      forgetScan();
    }
    setBusy(false);
  };

  if (!auth.ready || (!found && !busy)) return <Shell><p className="hint" role="status">Loading…</p></Shell>;

  if (!auth.configured)
    return (
      <Shell>
        <p className="notice">The phone remote isn&apos;t available on this site.</p>
      </Shell>
    );

  // A paired PC wins over the phone's own account, since pairing was the later choice.
  const paired = (claimed?.me === me ? claimed?.owner : undefined) ?? (found && "owner" in found ? found.owner : null);
  const owner = paired ?? (user && !user.is_anonymous ? me : null);
  const byCode = !!user?.is_anonymous || (!!paired && paired !== me);

  const disconnect = async () => {
    const sb = getSupabase();
    if (!sb || !me || busy) return;
    setBusy(true);
    setMsg("");
    const left = byCode && (await leavePc(sb, me));
    if (!byCode || user?.is_anonymous) await auth.signOut();
    else if (!left) setMsg("Couldn't disconnect. On your PC, choose Remove paired phones.");
    if (left || !byCode || user?.is_anonymous) {
      setClaimed(null);
      saved.set({ owner: null });
    }
    setBusy(false);
  };

  if (!owner && !busy && found && "error" in found)
    return (
      <Shell>
        <section className="side panel">
          <p role="status">{found.error}</p>
          <button type="button" className="btn solid" onClick={() => void saved.refresh()}>
            Try again
          </button>
        </section>
      </Shell>
    );

  if (owner && !scanned)
    return (
      <Controller key={owner} owner={owner}>
        {msg && <p className="notice" role="status">{msg}</p>}
        <button type="button" className="link-btn" onClick={disconnect} disabled={busy}>
          {byCode ? "Disconnect this phone" : "Sign out of this phone"}
        </button>
      </Controller>
    );

  return (
    <Shell>
      <section className="side panel r-connect" aria-label="Connect to your PC">
        <h2 className="r-h">Connect to your PC</h2>
        {auth.recovering && <NewPasswordForm auth={auth} />}
        <form onSubmit={pair} className="panel">
          <label htmlFor="code">Code from your PC</label>
          <input
            id="code"
            className="r-code"
            value={text}
            onChange={(e) => setTyped({ over: scanned, text: e.target.value })}
            placeholder="XXXX XXXX"
            aria-describedby="code-help"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={200} // room for a pasted link
          />
          <button type="submit" className="btn primary block" disabled={busy || !code}>
            {busy ? "Connecting…" : "Connect"}
          </button>
          {msg && <p className="notice" role="status">{msg}</p>}
          <p id="code-help" className="hint">
            {scanned && scanned === code
              ? "The code is filled in. Tap Connect to control that PC."
              : "On your PC, open the player, choose Account, then Connect a phone. Scan the picture or type the 8 characters here."}
          </p>
        </form>
        {owner ? (
          <button type="button" className="link-btn" onClick={forgetScan}>
            Not now
          </button>
        ) : (
          <>
            <p className="hint divider">or, without a code</p>
            <details className="r-signin" open={signingIn || news} onToggle={(e) => setSigningIn(e.currentTarget.open)}>
              <summary className="btn block">Sign in with your PC&apos;s account</summary>
              <SignInForm auth={auth} />
            </details>
          </>
        )}
      </section>
    </Shell>
  );
}

function Shell({ status, children }: { status?: Status; children: ReactNode }) {
  return (
    <main className="app remote">
      <header className="top">
        <h1 aria-label="Jubeline remote">
          <Brand />
        </h1>
        {status && (
          <p className={status.ok ? "r-status on" : "r-status"} role="status">
            {status.label}
          </p>
        )}
      </header>
      {status?.help && <p className="notice">{status.help}</p>}
      {children}
    </main>
  );
}

const NEXT_REPEAT = { off: "all", all: "one", one: "off" } as const;
const REPEAT_NAME = { off: "Repeat is off", all: "Repeating the queue", one: "Repeating this song" };

function Controller({ owner, children }: { owner: string; children: ReactNode }) {
  const [state, setState] = useState<RemoteState | null>(null);
  const [seeking, setSeeking] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Track[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const known = useRef(false);

  const link = useMemo(() => {
    const link = remoteLink({
      owner,
      side: "phone",
      greet: () => known.current || link.send({ t: "hello" } satisfies RemoteCmd),
      hear(payload) {
        const next = parseState(payload);
        if (!next) return;
        known.current = true;
        setState(next);
      },
    });
    return link;
  }, [owner]);
  const seen = useSyncExternalStore(link.subscribe, link.get, () => NO_LINK);
  const send = (cmd: RemoteCmd) => link.send(cmd);

  const now = useNow(500);
  const status = phoneStatus(seen, !pcOffline(state?.at ?? null, now), isOnline());
  const off = !status.ok;

  const search = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2 || busy) return;
    setBusy(true);
    setNote("");
    try {
      const res = await api(`/api/search?q=${encodeURIComponent(q)}`, { headers: await authHeaders() });
      const body = await res.json();
      const songs: Track[] = res.ok ? body.results : [];
      setFound(songs);
      if (!res.ok) setNote(body.message ?? "Search didn't work. Try again.");
      else if (!songs.length) setNote("No songs found.");
    } catch {
      setNote("Can't search right now. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  const seek = () => {
    if (seeking !== null) send({ t: "seek", to: seeking });
    setSeeking(null);
  };

  const s = state;
  const repeat = s?.repeat ?? "off";
  const end = Math.max(1, Math.floor(s?.duration ?? 0));
  const shown = Math.min(Math.floor(seeking ?? s?.time ?? 0), end);

  return (
    <Shell status={status}>
      <div className="layout r-layout">
        <section className="now" aria-label="Now playing">
          <div className="r-art">{s?.track?.thumb && <img src={s.track.thumb} alt="" />}</div>
          <div className="meta">
            <strong className="title">{s?.track?.title ?? (off ? "Not connected" : "Nothing playing")}</strong>
            <span className="chan">{s?.track?.channel ?? (off ? "The song on your PC shows up here" : "Search for a song to start")}</span>
          </div>

          <div className="seek">
            <span>{fmtTime(shown)}</span>
            <input
              type="range"
              aria-label="Position in the song"
              aria-valuetext={fmtTime(shown)}
              min={0}
              max={end}
              value={shown}
              onChange={(e) => setSeeking(Number(e.target.value))}
              onPointerUp={seek}
              onKeyUp={seek}
              disabled={off || !s?.track}
            />
            <span>{fmtTime(s?.duration ?? 0)}</span>
          </div>

          <div className="r-controls">
            <button type="button" className="r-ico" aria-label="Shuffle" aria-pressed={!!s?.shuffle} disabled={off} onClick={() => send({ t: "shuffle", on: !s?.shuffle })}>
              <Icn icon={Shuffle} size={20} />
            </button>
            <button type="button" className="r-ico" aria-label="Previous song" disabled={off} onClick={() => send({ t: "prev" })}>
              <Icn icon={SkipBack} size={24} />
            </button>
            <button type="button" className="r-start" aria-label={s?.playing ? "Pause" : "Start"} disabled={off} onClick={() => send({ t: "toggle" })}>
              <Icn icon={s?.playing ? Pause : Play} size={28} fill="currentColor" />
            </button>
            <button type="button" className="r-ico" aria-label="Next song" disabled={off} onClick={() => send({ t: "next" })}>
              <Icn icon={SkipForward} size={24} />
            </button>
            <button type="button" className="r-ico" aria-label={REPEAT_NAME[repeat]} aria-pressed={repeat !== "off"} disabled={off} onClick={() => send({ t: "repeat", mode: NEXT_REPEAT[repeat] })}>
              <Icn icon={repeat === "one" ? Repeat1 : Repeat} size={20} />
            </button>
          </div>

          <label className="vol">
            <Icn icon={Volume2} size={20} />
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={100}
              value={s?.volume ?? 0}
              disabled={off}
              onChange={(e) => {
                const volume = Number(e.target.value);
                setState((prev) => prev && { ...prev, volume });
                send({ t: "volume", set: volume });
              }}
            />
          </label>
        </section>

        <div className="r-lists">
          <section className="side" aria-label="Search">
            <form onSubmit={search} className="row" role="search">
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for a song" aria-label="Search for a song" enterKeyHint="search" maxLength={100} />
              <button type="submit" className="btn solid r-find" aria-label="Search" disabled={busy}>
                <Icn icon={Search} />
              </button>
            </form>
            {(busy || note) && <p className="hint" role="status">{busy ? "Searching…" : note}</p>}
            {found.length > 0 && (
              <ul className="list">
                {found.map((t) => (
                  <Row key={t.id} t={t}>
                    <button type="button" className="btn" disabled={off} onClick={() => send({ t: "play", track: t })}>
                      Start
                    </button>
                    <button
                      type="button"
                      className="btn sq"
                      aria-label={`Add ${t.title} to the queue`}
                      title="Add to the queue"
                      disabled={off}
                      onClick={() => {
                        send({ t: "queue", track: t });
                        setNote(`Added ${t.title} to the queue.`);
                      }}
                    >
                      <Icn icon={ListPlus} />
                    </button>
                  </Row>
                ))}
              </ul>
            )}
          </section>

          {s && s.queueLength > 0 && (
            <section className="side" aria-label="Queue">
              <h2 className="r-h">
                Queue <small>{s.queueLength}</small>
              </h2>
              <ul className="list">
                {s.queue.map((t, k) => {
                  const i = Math.max(0, s.current) + k;
                  const current = i === s.current;
                  return (
                    <Row key={`${t.id}-${i}`} t={t} current={current}>
                      {current ? (
                        <span className="hint">{s.playing ? "Playing" : "Paused"}</span>
                      ) : (
                        <button type="button" className="btn" disabled={off} onClick={() => send({ t: "playIndex", i })}>
                          Start
                        </button>
                      )}
                    </Row>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
      <footer className="r-foot">{children}</footer>
    </Shell>
  );
}

function Row({ t, current, children }: { t: Track; current?: boolean; children: ReactNode }) {
  return (
    <li className="r-row" aria-current={current || undefined}>
      {t.thumb ? <img src={t.thumb} alt="" width={56} height={42} loading="lazy" /> : <i />}
      <div className="info">
        <span className="t">{t.title}</span>
        <span className="c">{t.channel}</span>
      </div>
      {children}
    </li>
  );
}
