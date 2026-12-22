import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "@/features/auth/supabase";
import { logProblem } from "@/shared/lib/problem";
import { CHANNEL_PREFIX } from "./protocol";

export type Link = "off" | "connecting" | "on" | "error" | "refused";

/** `met` turns true once we know who else is there, so 0 peers is a fact and not a guess. */
export type Seen = { link: Link; peers: number; met: boolean };

export const NO_LINK: Seen = { link: "off", peers: 0, met: false };
const OPENING: Seen = { link: "connecting", peers: 0, met: false };

type Side = "pc" | "phone";
const OTHER: Record<Side, Side> = { pc: "phone", phone: "pc" };
/** What each side says. The other side listens for it. */
const SAYS: Record<Side, string> = { pc: "state", phone: "cmd" };

type Opts = {
  /** The PC's user id, which names the channel. Null keeps the link off. */
  owner: string | null;
  side: Side;
  /** A message from the other side. Not checked: parse it. */
  hear: (payload: unknown) => void;
  /** Runs when someone on the other side arrives or leaves and at least one is there, then every `every` ms. */
  greet: () => void;
  every?: number;
};

/** The library hands back a channel that is still closing, and joining that one does nothing. So wait for it. */
let closing: Promise<unknown> = Promise.resolve();

/**
 * The channel between a PC and its phones, for useSyncExternalStore: open while watched, closed after.
 * Who may join is decided by the "remote channel" policies in supabase/migrations.
 */
export function remoteLink({ owner, side, hear, greet, every }: Opts) {
  const watchers = new Set<() => void>();
  let seen = owner ? OPENING : NO_LINK;
  let chan: RealtimeChannel | null = null;
  let close = () => {};

  function set(next: Partial<Seen>) {
    seen = { ...seen, ...next };
    watchers.forEach((tell) => tell());
  }

  function open() {
    const sb = getSupabase();
    if (!sb || !owner) return () => {};
    let dead = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    void (async () => {
      await closing;
      try {
        await sb.realtime.setAuth();
      } catch {}
      if (dead) return;
      const ch = sb.channel(CHANNEL_PREFIX + owner, {
        config: {
          private: true,
          broadcast: { self: false, ack: false },
          presence: { key: `${side}-${Math.random().toString(36).slice(2, 10)}` },
        },
      });
      chan = ch;
      ch.on("broadcast", { event: SAYS[OTHER[side]] }, ({ payload }) => hear(payload));
      ch.on("presence", { event: "sync" }, () => {
        const peers = Object.keys(ch.presenceState()).filter((key) => key.startsWith(OTHER[side] + "-")).length;
        set({ peers, met: true });
        if (peers) greet();
      });
      ch.subscribe((status, err) => {
        if (dead) return;
        if (status === "SUBSCRIBED") {
          set({ link: "on" });
          void ch.track({ role: side });
        } else if (status === "CLOSED") set(NO_LINK);
        else {
          const link = /unauthorized|permission/i.test(err?.message ?? "") ? "refused" : "error";
          if (link !== seen.link) logProblem("remote", { name: status, code: link });
          set({ link, peers: 0, met: false });
        }
      });
      if (every) timer = setInterval(() => seen.peers && greet(), every);
    })();

    return () => {
      dead = true;
      clearInterval(timer);
      if (chan) closing = sb.removeChannel(chan).catch(() => {});
      chan = null;
      seen = OPENING;
    };
  }

  return {
    get: () => seen,
    send(payload: object) {
      void chan?.send({ type: "broadcast", event: SAYS[side], payload });
    },
    subscribe(tell: () => void) {
      watchers.add(tell);
      if (watchers.size === 1) close = open();
      return () => {
        watchers.delete(tell);
        if (!watchers.size) close();
      };
    },
  };
}
