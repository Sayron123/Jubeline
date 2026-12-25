"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Auth } from "@/features/auth/auth";
import { Link, useGo } from "@/shared/nav";
import { inApp } from "@/shared/lib/site";
import { scanInApp, useCanScan, watchCamera, type Scan } from "./camera";
import { connect, last, useLast } from "./connect";
import { toAsk, type Player } from "./players";
import { closeCodeForm, openCodeForm } from "./scan";
import { visit } from "./visit";
import { askText, MUSIC_STOPS } from "./words";

/** Opens the remote inside the app for one of the account's own PCs. */
function useControl(me: string | undefined) {
  const go = useGo();
  return (pc: Player) => {
    if (!me) return;
    visit.answer([pc]);
    last.choose(me, me, { want: { key: pc.key, dev: pc.dev } });
    closeCodeForm();
    go("/remote");
  };
}

/** Scans a code and connects. Used by the panel below and by the code form, which both draw `view`. */
export function useScanner(done?: () => void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [answer, setAnswer] = useState<{ give: (res: Scan) => void } | null>(null);
  const scan = async () => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    const res = inApp ? await scanInApp() : await new Promise<Scan>((give) => setAnswer({ give }));
    setAnswer(null);
    const err = res && ("error" in res ? res.error : await connect(res.code));
    setBusy(false);
    if (err) setMsg(err);
    else if (res) done?.();
  };
  const close = () => answer?.give(null);
  return { busy, msg, scan, close, view: answer && <Camera give={answer.give} /> };
}

/** The camera's picture in a browser. It is part of the page and no pop-up, because nothing may cover the video. */
function Camera({ give }: { give: (res: Scan) => void }) {
  const [attach] = useState(() => (video: HTMLVideoElement) => watchCamera(video, give));
  return (
    <div className="r-camera">
      <video ref={attach} muted playsInline aria-label="Camera" />
      <p className="hint">Point at the QR code on the PC.</p>
      <button type="button" className="btn" onClick={() => give(null)}>
        Close camera
      </button>
    </div>
  );
}

type Props = { auth: Auth; pcs: Player[]; playing: boolean };

/**
 * The PCs this phone can control, in its Account tab. Shows nothing while there are none. PCs show phones.tsx there
 * instead.
 */
export default function Control({ auth, pcs, playing }: Props) {
  const control = useControl(auth.usr?.id);
  const me = auth.ses?.user.id;
  const saved = useLast();
  // A PC paired by code is on someone else's channel, so this phone can't see from here whether it is open.
  const paired = !!me && saved?.me === me && (saved.owner !== me || !auth.usr);
  const isLastPc = (pc: Player) => saved?.me === me && saved?.owner === me && saved?.want?.dev === pc.dev;
  const canReopen = paired || pcs.some(isLastPc);
  if (!paired && !pcs.length) return null;

  return (
    <section aria-label="Control your PC" className="card">
      <h3>Control your PC</h3>
      {paired && (
        <div className="pc">
          <span className="card-state">
            Your PC
            <small>Paired with this phone</small>
          </span>
          <Link href="/remote" className="btn solid" onClick={closeCodeForm}>
            Open the remote
          </Link>
        </div>
      )}
      {pcs.map((pc, i) => (
        <div className="pc" key={pc.key}>
          <span className="card-state">
            {pc.name}
            <small>Open now</small>
          </span>
          <button type="button" className={isLastPc(pc) || (!canReopen && i === 0) ? "btn solid" : "btn"} aria-label={isLastPc(pc) ? `Open the remote for ${pc.name}` : `Control ${pc.name}`} onClick={() => control(pc)}>
            {isLastPc(pc) ? "Open the remote" : "Control"}
          </button>
        </div>
      ))}
      {playing && <p className="hint">{MUSIC_STOPS}</p>}
    </section>
  );
}

/** The other way to a PC, folded away: a code, for a PC with another account or none. */
export function ControlByCode({ auth, playing }: Omit<Props, "pcs">) {
  const go = useGo();
  const scanner = useScanner(() => {
    closeCodeForm();
    go("/remote");
  });
  const scans = useCanScan();
  return (
    <details className="card by-code" onToggle={(e) => !e.currentTarget.open && scanner.close()}>
      <summary>Control a PC with a code</summary>
      <div>
        <p className="hint">On the PC, choose Account, then Connect a phone. {!scans && "Point your phone's camera at the QR code there, or type the code here."}</p>
        {scanner.view ?? (
          <div className="row wrap">
            {scans && (
              <button type="button" className="btn" onClick={scanner.scan} disabled={scanner.busy || !auth.ready}>
                {scanner.busy ? "Connecting…" : "Scan QR"}
              </button>
            )}
            <Link href="/remote" className="btn" onClick={openCodeForm}>
              Type code
            </Link>
          </div>
        )}
        <p className="hint">
          {auth.usr
            ? "Your own PCs need no code. They show up on this page while Jubeline is open on them."
            : "Is it your own PC? Sign in with the same account on both, and you need no code."}
        </p>
        {playing && <p className="hint">{MUSIC_STOPS}</p>}
        {scanner.msg && (
          <p className="notice" role="status">
            {scanner.msg}
          </p>
        )}
      </div>
    </details>
  );
}

/** The pop-up on the phone when the player opens on a PC with the same account. Each PC is asked about once per visit. */
export function AskPc({ me, pcs, playing }: { me: string | undefined; pcs: Player[]; playing: boolean }) {
  const answered = useSyncExternalStore(visit.subscribe, visit.get, () => null);
  const control = useControl(me);
  const ask = useMemo(() => (answered ? toAsk(pcs, answered) : []), [pcs, answered]);
  if (!ask.length) return null;
  const one = ask.length === 1;
  return (
    <section className="ask-pc" aria-label="Control your PC">
      <p role="status">
        {askText(ask.length)}
        {one && <small>{ask[0].name}</small>}
        {playing && <small>{MUSIC_STOPS}</small>}
      </p>
      <div>
        {ask.map((pc) => (
          <button key={pc.key} type="button" className="btn solid" onClick={() => control(pc)}>
            {one ? "Control this PC" : pc.name}
          </button>
        ))}
        <button type="button" className="btn" onClick={() => visit.answer(ask)}>
          Not now
        </button>
      </div>
    </section>
  );
}
