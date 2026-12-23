import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "@/features/auth/supabase";
import { logProblem } from "@/shared/lib/problem";
import { readRoom } from "./players";
import { CHANNEL_PREFIX } from "./protocol";
import { HEARS, NO_LINK, type Seen, type Wire, type WireOpts } from "./wire";

const OPENING: Seen = { ...NO_LINK, link: "connecting" };

/** The library hands back a channel that is still closing, and joining that one does nothing. So wait for it. */
let closing: Promise<unknown> = Promise.resolve();

/**
 * The channel between players and phones, for useSyncExternalStore: open while watched, closed after.
 * Who may join is decided by the "remote channel" policies in supabase/migrations. Everyone let in can read
 * and send everything on it: who a message is from or for is a rule the apps follow, not one the server checks.
 */
export function remoteLink({ owner, side, about = {}, hear, tick, every }: WireOpts): Wire {
  const watchers = new Set<() => void>();
  let seen = owner ? OPENING : NO_LINK;
  let shown = about;
  let chan: RealtimeChannel | null = null;
  let close = () => {};

  function set(next: Partial<Seen>) {
    seen = { ...seen, ...next };
    watchers.forEach((changed) => changed());
  }

  function show() {
    if (side !== "watch" && seen.link === "on") void chan?.track(shown);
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
      const key = `${side}-${Math.random().toString(36).slice(2, 10)}`;
      const ch = sb.channel(CHANNEL_PREFIX + owner, {
        config: { private: true, broadcast: { self: false, ack: false }, presence: { key } },
      });
      chan = ch;
      for (const event of HEARS[side]) ch.on("broadcast", { event }, ({ payload }) => hear?.(event, payload));
      ch.on("presence", { event: "sync" }, () => {
        if (!dead) set({ ...readRoom(ch.presenceState()), met: true });
      });
      ch.subscribe((status, err) => {
        if (dead) return;
        if (status === "SUBSCRIBED") {
          set({ link: "on", key });
          show();
        } else if (status === "CLOSED") set(NO_LINK);
        else {
          const link = /unauthorized|permission/i.test(err?.message ?? "") ? "refused" : "error";
          if (link !== seen.link) logProblem("remote", { name: status, code: link });
          set({ ...NO_LINK, link });
        }
      });
      if (every && tick) timer = setInterval(tick, every);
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
    send(event, payload) {
      void chan?.send({ type: "broadcast", event, payload });
    },
    tell(next) {
      shown = next;
      show();
    },
    subscribe(changed) {
      watchers.add(changed);
      if (watchers.size === 1) close = open();
      return () => {
        watchers.delete(changed);
        if (!watchers.size) close();
      };
    },
  };
}
