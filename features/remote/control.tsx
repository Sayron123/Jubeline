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
  /** The PC this phone was last connected to. */
  const known = (pc: Player) => saved?.me === me && saved?.owner === me && saved?.want?.dev === pc.dev;
  const back = paired || pcs.some(known); // then the way back stands out, not the other PCs

  return (
    <section aria-label="Control your PC" className="panel">
      <h3 className="r-h">Control your PC</h3>
      <p className="hint">Use this phone as a remote. The music plays on your PC.</p>
      {paired && (
        <div className="pc">
          <span>
            Your PC
            <small>Paired with this phone</small>
          </span>
          <Link href="/remote" className="btn solid" onClick={closeCodeForm}>
            Open the remote
          </Link>
        </div>
      )}
      {pcs.map((pc) => (
        <div className="pc" key={pc.key}>
          <span>
            {pc.name}
            <small>Open now</small>
          </span>
          <button type="button" className={known(pc) || !back ? "btn solid" : "btn"} aria-label={known(pc) ? `Open the remote for ${pc.name}` : `Control ${pc.name}`} onClick={() => control(pc)}>
            {known(pc) ? "Open the remote" : "Control"}
          </button>
        </div>
      ))}
      <p className="hint">
        {has
          ? "To connect another PC, choose Account on that PC, then Connect a phone."
          : auth.usr
            ? "PCs that use your account show up here while Jubeline is open on them. For another PC, use a code: on that PC choose Account, then Connect a phone."
            : "On your PC choose Account, then Connect a phone. Or sign in below with your PC's account. Then you don't need a code."}
      </p>
      <div className="row wrap">
        {scans && (
          <button type="button" className={has ? "btn" : "btn solid"} onClick={scanner.scan} disabled={scanner.busy || !auth.ready}>
            {scanner.busy ? "Connecting…" : "Scan QR"}
          </button>
        )}
        <Link href="/remote" className="btn" onClick={openCodeForm}>
          Type code
        </Link>
      </div>
      {!scans && <p className="hint">To scan, point your phone&apos;s camera at the QR code on your PC.</p>}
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
