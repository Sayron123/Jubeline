"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import type { Auth } from "@/features/auth/auth";
import { useNow } from "@/shared/hooks/clock";
import { fmtTime } from "@/shared/lib/format";
import { live } from "@/shared/lib/live";
import { siteUrl } from "@/shared/lib/site";
import { Seg } from "@/shared/ui";
import { pairLink, showCode } from "./code";
import type { Host } from "./host";
import { createPairCode, pairedPhones, unpairAll } from "./pair";
import Qr from "./qr";
import { hostStatus } from "./words";

type Props = { auth: Auth; remote: Host };
type Way = "qr" | "code";
type Pair = { code: string; expiresAt: number; phones: number };

/** The PC side of the phone remote: shows a QR code or a code to type, and removes paired phones. */
export default function Phones({ auth, remote }: Props) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const [asking, setAsking] = useState(false);
  const [way, setWay] = useState<Way>("qr");
  const me = auth.ses?.user.id;

  // A phone arriving or leaving can change the number of pairings, so it loads them again.
  const pairings = useMemo(
    () =>
      live(async () => {
        const sb = getSupabase();
        return sb && me ? pairedPhones(sb, me) : 0;
      }),
    [me, remote.phones],
  );
  const paired = useSyncExternalStore(pairings.subscribe, pairings.get, () => undefined) ?? 0;
  const status = hostStatus(remote.linked, remote.phones, remote.waits);
  const joined = !!pair && remote.phones > pair.phones;

  const connect = async () => {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    setMsg("");
    setAsking(false);
    const res = await createPairCode(sb);
    if ("error" in res) setMsg(res.error);
    else setPair({ ...res, phones: remote.phones });
    setBusy(false);
  };

  const remove = async () => {
    const sb = getSupabase();
    if (!sb || !me) return;
    setAsking(false);
    const err = await unpairAll(sb, me);
    setMsg(err ?? "Paired phones removed.");
    void pairings.refresh();
  };

  return (
    <section aria-label="Phone remote" className="panel">
      <h3 className="r-h">Phone remote</h3>
      <p className="hint">Control the music on this PC from your phone.</p>
      {status && (
        <p className="hint" role="status">
          {status}
        </p>
      )}

      {remote.name && (
        <p className="hint">
          Jubeline is open in more than one place. Your phone shows this player as <strong>{remote.name}</strong>.
        </p>
      )}

      {pair && !joined ? (
        <Code key={pair.code} pair={pair} way={way} onWay={setWay} account={!!auth.usr} busy={busy} onNew={connect} onClose={() => setPair(null)} />
      ) : (
        <div className="row wrap">
          <button type="button" className="btn solid" onClick={connect} disabled={busy || !auth.ready}>
            {busy ? "Getting a code…" : remote.phones ? "Connect another phone" : "Connect a phone"}
          </button>
          {paired > 0 && !asking && (
            <button type="button" className="btn" onClick={() => setAsking(true)}>
              Remove paired phones
            </button>
          )}
        </div>
      )}

      {asking && paired > 0 && (
        <div className="notice" role="group" aria-label="Remove paired phones">
          <p>
            Remove {paired === 1 ? "the paired phone" : `all ${paired} paired phones`}? {paired === 1 ? "It needs" : "They need"} a new
            code to connect again.
          </p>
          <div className="row wrap">
            <button type="button" className="btn solid" onClick={remove}>
              Remove
            </button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>
              Keep
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p className="notice" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

type CodeProps = { pair: Pair; way: Way; onWay: (way: Way) => void; account: boolean; busy: boolean; onNew: () => void; onClose: () => void };

/** The panel scrolls, and the code is of no use below its edge. */
function show(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest" });
  return () => {};
}

function Code({ pair, way, onWay, account, busy, onNew, onClose }: CodeProps) {
  const left = pair.expiresAt - useNow(1000);
  const remote = siteUrl("/remote");

  if (left <= 0)
    return (
      <div className="pair">
        <p>That code ran out.</p>
        <div className="row wrap">
          <button type="button" className="btn solid" onClick={onNew} disabled={busy}>
            Get a new code
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );

  return (
    <div className="pair" ref={show}>
      <Seg
        label="How to connect"
        value={way}
        onChange={onWay}
        options={[
          { id: "qr", name: "QR" },
          { id: "code", name: "Code" },
        ]}
      />
      {way === "qr" ? (
        <>
          <Qr text={pairLink(remote, pair.code)} label="QR code for your phone. Choose Code above to type it instead." />
          <p className="hint">
            In Jubeline on your phone, choose <strong>Account</strong>, then <strong>Scan QR</strong>. Without the app, use your
            phone&apos;s camera.
          </p>
        </>
      ) : (
        <>
          <p className="pair-code">
            <span>{showCode(pair.code)}</span>
          </p>
          <p className="hint">
            In Jubeline on your phone, choose <strong>Account</strong>, then <strong>Type code</strong>. Without the app, open{" "}
            <strong>{remote.replace(/^https?:\/\//, "")}</strong>.
          </p>
        </>
      )}
      <small className="pair-left">Works once. Runs out in {fmtTime(left / 1000)}.</small>
      {account && <p className="hint">A phone that is signed in to your account needs no code.</p>}
      <div className="row wrap">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
