"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Auth } from "@/features/auth/auth";
import { Link, useGo } from "@/shared/nav";
import { canScan, scanCode } from "./camera";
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

/** Scans a code and connects. Used by the panel below and by the code form. */
export function useScanner(done?: () => void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const scan = async () => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    const res = await scanCode();
    const err = res && ("error" in res ? res.error : await connect(res.code));
    setBusy(false);
    if (err) setMsg(err);
    else if (res) done?.();
  };
  return { busy, msg, scan };
}

type Props = { auth: Auth; pcs: Player[]; playing: boolean };

/** The phone's side of the remote, in the Account tab. PCs show phones.tsx there instead. */
export default function Control({ auth, pcs, playing }: Props) {
  const go = useGo();
  const control = useControl(auth.usr?.id);
  const scanner = useScanner(() => {
    closeCodeForm();
    go("/remote");
  });
  const me = auth.ses?.user.id;
  const saved = useLast();
  // A PC paired by code is on someone else's channel, so this phone can't see from here whether it is open.
  const paired = !!me && saved?.me === me && (saved.owner !== me || !auth.usr);
  const scans = canScan();
  const has = paired || pcs.length > 0;
  const isLastPc = (pc: Player) => saved?.me === me && saved?.owner === me && saved?.want?.dev === pc.dev;
  const canReopen = paired || pcs.some(isLastPc);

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
      {!has && (
        <p className="card-state">
          No PC connected yet
          <small>This phone works as a remote. The music plays on your PC.</small>
        </p>
      )}
      <div className="row wrap">
        {scans && (
          <button type="button" className={has ? "btn" : "btn solid"} onClick={scanner.scan} disabled={scanner.busy || !auth.ready}>
            {scanner.busy ? "Connecting…" : "Scan QR"}
          </button>
        )}
        <Link href="/remote" className={has || scans ? "btn" : "btn solid"} onClick={openCodeForm}>
          Type code
        </Link>
      </div>
      <p className="hint">
        {has
          ? "For another PC, choose Account on that PC, then Connect a phone."
          : auth.usr
            ? "Your PC shows up here while Jubeline is open on it. Or choose Account on your PC, then Connect a phone."
            : "On your PC, choose Account, then Connect a phone. Or sign in below with your PC's account and skip the code."}
      </p>
      {!has && !scans && <p className="hint">To scan, point your phone&apos;s camera at the QR code on your PC.</p>}
      {playing && <p className="hint">{MUSIC_STOPS}</p>}
      {scanner.msg && (
        <p className="notice" role="status">
          {scanner.msg}
        </p>
      )}
    </section>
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
