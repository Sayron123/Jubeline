import { parseCode } from "./code.ts";
import { alone, type Phone } from "./players.ts";
import { HEARTBEAT_MS, parseCmd, type RemoteCmd, type RemoteState } from "./protocol.ts";
import type { OpenWire, Seen, Wire } from "./wire.ts";

type Opts = {
  owner: string | null;
  /** This player's install id and short name. */
  me: { dev: string; name: string };
  state: () => Omit<RemoteState, "at">;
  run: (cmd: RemoteCmd) => void;
  /** The last pairing code this player showed, or "". */
  code: () => string;
  /** A phone on this channel used that code. Called again when the phone asks again. */
  onUsed: (code: string) => void;
};

/** The phones that control this player. An old phone talks to every player, so it only counts when this is the only one. */
export function phonesOf({ players, phones, key }: Seen): Phone[] {
  const only = alone(players, key);
  return phones.filter((p) => (p.old ? only : !!key && p.to === key));
}

/** An old phone is connected but ignored, because it can't say which player it means. */
export const oldPhoneWaits = ({ players, phones, key }: Seen) => !alone(players, key) && phones.some((p) => p.old);

/** A player's side of the remote: tells its phones what is playing and obeys only what is meant for it. */
export function playerDesk(open: OpenWire, { owner, me, state, run, code, onUsed }: Opts): Pick<Wire, "get" | "subscribe"> {
  function tell() {
    const seen = wire.get();
    const mine = phonesOf(seen);
    if (!mine.length) return;
    const now = { ...state(), from: seen.key };
    if (mine.some((p) => !p.old)) wire.send("now", now);
    if (mine.some((p) => p.old)) wire.send("state", now);
  }

  function hear(event: string, payload: unknown) {
    if (!payload || typeof payload !== "object") return;
    const { players, key } = wire.get();
    const msg = payload as Record<string, unknown>;
    if (event === "who") {
      const used = typeof msg.code === "string" ? parseCode(msg.code) : null;
      if (!key || !used || used !== code()) return;
      wire.send("mine", { from: key, code: used });
      onUsed(used);
      return;
    }
    if (event === "do" ? !key || msg.to !== key : !alone(players, key)) return;
    const cmd = parseCmd(payload);
    if (!cmd) return;
    if (cmd.t !== "hello") run(cmd);
    setTimeout(tell, cmd.t === "hello" ? 0 : 250); // after the player has reacted
  }

  const wire = open({ owner, side: "pc", about: { role: "pc", ...me }, hear, tick: tell, every: HEARTBEAT_MS });
  return {
    get: wire.get,
    subscribe(changed) {
      const heard = () => {
        changed();
        tell();
      };
      return wire.subscribe(heard);
    },
  };
}
