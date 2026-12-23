"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ListPlus, Pause, Play, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { useAuth } from "@/features/auth/auth";
import SignInForm, { NewPasswordForm } from "@/features/auth/form";
import { authHeaders } from "@/features/auth/headers";
import { getSupabase } from "@/features/auth/supabase";
import { useDesktop } from "@/features/dev/bridge";
import { useNow } from "@/shared/hooks/clock";
import { fmtTime } from "@/shared/lib/format";
import { live } from "@/shared/lib/live";
import { isOnline } from "@/shared/lib/problem";
import { api, inApp } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { Link } from "@/shared/nav";
import { Icn } from "@/shared/ui";
import Brand from "@/shared/ui/brand";
import { canScan } from "./camera";
import { parseCode } from "./code";
import { connect, last, useLast } from "./connect";
import { useScanner } from "./control";
import { ownerOf, type Last } from "./last";
import { remoteLink } from "./link";
import { leavePc, pairedOwner } from "./pair";
import { pcOffline } from "./protocol";
import { NO_ROOM, phoneRoom } from "./room";
import { closeCodeForm, openCodeForm, useCodeForm } from "./scan";
import { phoneStatus, type Status } from "./words";

export default function RemoteApp() {
  const auth = useAuth();
  const { code: scanned, open: form } = useCodeForm();
  const [typed, setTyped] = useState({ over: "", text: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const chosen = useLast();
  const scanner = useScanner(closeCodeForm);

  // The form shows how a sign-in is going, so it must not stay folded then.
  const news = !!auth.problem || !!auth.browser.problem || auth.browser.step !== "idle";
  const user = auth.ses?.user;
  const me = user?.id;
  const anon = !!user?.is_anonymous;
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
    if (busy || scanner.busy || !code) return;
    setBusy(true);
    setMsg("");
    const err = await connect(code);
    if (err) setMsg(err);
    else {
      setTyped({ over: "", text: "" });
      closeCodeForm();
    }
    setBusy(false);
  };

  if (!auth.ready || (!found && !busy && !scanner.busy)) return <Shell><p className="hint" role="status">Loading…</p></Shell>;

  if (!auth.configured)
    return (
      <Shell>
        <p className="notice">The phone remote isn&apos;t available on this site.</p>
      </Shell>
    );

  const owner = ownerOf(chosen, { me, guest: anon, paired: found && "owner" in found ? found.owner : null });
  const byCode = anon || owner !== me;

  const disconnect = async () => {
    const sb = getSupabase();
    if (!sb || !me || busy) return;
    setBusy(true);
    setMsg("");
    const left = byCode && (await leavePc(sb, me));
    if (!byCode || anon) await auth.signOut();
    else if (!left) setMsg("Couldn't disconnect. On your PC, choose Remove paired phones.");
    if (left || !byCode || anon) {
      last.clear();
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

  if (me && owner && !form) {
    const mine = chosen?.me === me && chosen.owner === owner ? chosen : null;
    return (
      <Controller key={`${owner}-${mine?.turn ?? 0}`} me={me} owner={owner} guest={byCode} chosen={mine}>
        {msg && <p className="notice" role="status">{msg}</p>}
        <button type="button" className="link-btn" onClick={openCodeForm} disabled={busy}>
          Connect with a code
        </button>
        {/* In the app, signing out belongs in Settings: it signs out the whole app. */}
        {(byCode || !inApp) && (
          <button type="button" className="link-btn" onClick={disconnect} disabled={busy}>
            {byCode ? "Disconnect this phone" : "Sign out of this phone"}
          </button>
        )}
      </Controller>
    );
  }

  return (
    <Shell>
      <section className="side panel r-connect" aria-label="Connect to your PC">
        <h2 className="r-h">Connect to your PC</h2>
        {auth.recovering && <NewPasswordForm auth={auth} />}
        {canScan() && (
          <button type="button" className="btn solid block" onClick={scanner.scan} disabled={busy || scanner.busy}>
            {scanner.busy ? "Connecting…" : "Scan QR"}
          </button>
        )}
        {scanner.msg && <p className="notice" role="status">{scanner.msg}</p>}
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
          <button type="submit" className="btn primary block" disabled={busy || scanner.busy || !code}>
            {busy ? "Connecting…" : "Connect"}
          </button>
          {msg && <p className="notice" role="status">{msg}</p>}
          <p id="code-help" className="hint">
            {scanned && scanned === code
              ? "The code is filled in. Tap Connect to control that PC."
              : "On your PC, open the player, choose Account, then Connect a phone and Code. Type the 8 characters here."}
          </p>
        </form>
        {owner ? (
          <button type="button" className="link-btn" onClick={closeCodeForm}>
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
  const native = useDesktop(); // the desktop app has its own way back in the window's bar
  return (
    <main className="app remote">
      <header className="top">
        {!native && (
          <Link href="/player" className="r-back">
            <Icn icon={ArrowLeft} /> Player
          </Link>
        )}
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

type ControllerProps = { me: string; owner: string; guest: boolean; chosen: Last | null; children: ReactNode };

function Controller({ me, owner, guest, chosen, children }: ControllerProps) {
  const [seeking, setSeeking] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Track[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Only the choice this screen was opened with counts. The room follows the PC from there, and a new choice
  // starts a new screen.
  const [start] = useState(chosen);

  const room = useMemo(
    () =>
      phoneRoom(remoteLink, {
        owner,
        guest,
        want: start?.want ?? null,
        code: start?.code ?? "",
        keep: (want) => last.keep(me, owner, want),
      }),
    [me, owner, guest, start],
  );
  const { seen, choice, offers, state } = useSyncExternalStore(room.subscribe, room.get, () => NO_ROOM);
  const send = room.send;

  const now = useNow(500);
  const status = phoneStatus(seen, choice.is, !pcOffline(state?.at ?? null, now), isOnline());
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
      {offers.length > 0 && (
        <section className="r-pcs panel" aria-label="Choose a PC">
          <h2 className="r-h">Choose a PC</h2>
          {offers.map((pc) => (
            <button key={pc.key} type="button" className="btn block" onClick={() => room.pick(pc)}>
              {pc.name}
            </button>
          ))}
        </section>
      )}
      {choice.is === "player" && (
        <p className="r-pc">
          Controlling <strong>{choice.player.name}</strong>
          {!guest && seen.players.length > 1 && (
            <button type="button" className="link-btn" onClick={room.change}>
              Change
            </button>
          )}
        </p>
      )}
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
                room.guess({ volume });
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
