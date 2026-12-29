"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import type { Auth } from "@/features/auth/auth";
import { useNow } from "@/shared/hooks/clock";
import { fmtTime } from "@/shared/lib/format";
import { live } from "@/shared/lib/live";
import { siteUrl } from "@/shared/lib/site";
import { Seg } from "@/shared/ui";
import { pairLink } from "./code";
import { CodeShown } from "./code-boxes";
import type { Host } from "./host";
import { newPhonePairedWithCode, pairedPhones, showPairCode, unpairAll } from "./pair";
import Qr from "./qr";
import { shown, type Shown } from "./shown";
import { CODE_USED, hostStatus, PHONE_CONNECTED, REMOVED, REMOVED_OWN } from "./words";

type Props = { auth: Auth; remote: Host };
type Way = "qr" | "code";

/** The PC side of the phone remote: shows a QR code or a code to type, and removes paired phones. */
export default function Phones({ auth, remote }: Props) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [way, setWay] = useState<Way>("qr");
  const me = auth.ses?.user.id;
  const [finishedBeforeOpening] = useState(() => {
    const was = shown.get();
    return was?.step === "open" && was.expiresAt > Date.now() ? null : was;
  });
  const now = useSyncExternalStore(shown.subscribe, shown.get, () => null);
  const pair = now && now !== finishedBeforeOpening && now.owner === me ? now : null;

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
  const used = pair?.step === "phoneConnected" ? remote.phones > 0 && PHONE_CONNECTED : pair?.step === "usedInDatabase" && CODE_USED;

  const connect = async () => {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    setMsg("");
    setAsking(false);
    setMsg((await showPairCode(sb)) ?? "");
    setBusy(false);
  };

  const remove = async () => {
    const sb = getSupabase();
    if (!sb || !me) return;
    setAsking(false);
    const err = await unpairAll(sb, me);
    setMsg(err ?? (auth.usr ? REMOVED_OWN : REMOVED));
    void pairings.refresh();
  };

  return (
    <section aria-label="Phone remote" className="card">
      <h3>Phone remote</h3>
      {!status && <p className="card-state card-dot">No phone connected yet</p>}
      {status && (
        <p className="card-state card-dot" data-on={remote.phones > 0 || undefined} role="status">
          {status}
        </p>
      )}

      {remote.name && (
        <p className="hint">
          Jubeline is open in more than one place. Your phone shows this player as <strong>{remote.name}</strong>.
        </p>
      )}

      {used && (
        <p className="notice" role="status">
          {used}
        </p>
      )}

      {pair?.step === "open" ? (
        <Code key={pair.code} pair={pair} way={way} onWay={setWay} account={!!auth.usr} busy={busy} onNew={connect} onClose={() => shown.dismiss(pair.code)} />
      ) : (
        <>
          <button type="button" className="btn solid" onClick={connect} disabled={busy || !auth.ready}>
            {busy ? "Getting a code…" : remote.phones ? "Connect another phone" : "Connect a phone"}
          </button>
          <p className="hint">Use your phone to control the music on this PC.</p>
          {paired > 0 && !asking && (
            <button type="button" className="link-btn" onClick={() => setAsking(true)}>
              Remove paired phones
            </button>
          )}
        </>
      )}

      {asking && paired > 0 && (
        <div className="notice" role="group" aria-label="Remove paired phones">
          <p>
            Remove {paired === 1 ? "the paired phone" : `all ${paired} paired phones`}? {paired === 1 ? "It needs" : "They need"} a new
            code to connect again.
          </p>
          <div className="row wrap">
            <button type="button" className="btn" onClick={remove}>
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

type CodeProps = { pair: Shown; way: Way; onWay: (way: Way) => void; account: boolean; busy: boolean; onNew: () => void; onClose: () => void };

/** The panel scrolls, and the code is of no use below its edge. */
function show(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest" });
  return () => {};
}

function Code({ pair, way, onWay, account, busy, onNew, onClose }: CodeProps) {
  const left = pair.expiresAt - useNow(1000);
  const remote = siteUrl("/remote");
  const databaseWatch = useMemo(
    () =>
      live(async () => {
        const sb = getSupabase();
        if (sb && (await newPhonePairedWithCode(sb, pair))) shown.usedInDatabase(pair.code);
      }, 5000),
    [pair],
  );
  useSyncExternalStore(databaseWatch.subscribe, databaseWatch.get, () => undefined);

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
            In Jubeline on your phone, choose <strong>Account</strong>, <strong>Control a PC with a code</strong>, then <strong>Scan QR</strong>. Without the app, use your
            phone&apos;s camera.
          </p>
        </>
      ) : (
        <>
          <CodeShown code={pair.code} />
          <p className="hint">
            In Jubeline on your phone, choose <strong>Account</strong>, <strong>Control a PC with a code</strong>, then <strong>Type code</strong>. Without the app, open{" "}
            <strong>{remote.replace(/^https?:\/\//, "")}</strong>.
          </p>
        </>
      )}
      <small className="pair-left">Works once. Runs out in {fmtTime(left / 1000)}.</small>
      {account && <p className="hint">A phone signed in to your account needs no code.</p>}
      <div className="row wrap">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
