import { choose, offered, type Choice, type Player, type Want } from "./players.ts";
import { HEARTBEAT_MS, OFFLINE_AFTER_MS, parseState, type RemoteCmd, type RemoteState } from "./protocol.ts";
import { NO_LINK, type OpenWire, type Seen } from "./wire.ts";

type Opts = {
  owner: string;
  /** Let in by a code: only the PC that made it may be shown. */
  guest: boolean;
  /** The player to control, if one was chosen before. */
  want: Want | null;
  /** The code this phone just used. The PC that made it answers, and that PC is chosen. */
  code: string;
  /** Called when a player is chosen that can be recognised next time. */
  keep: (want: Want) => void;
  /** Called each time the channel is closed to this phone. Its pairing may have ended, or only the connection. */
  shut: () => void;
  now?: () => number;
};

export type Room = { seen: Seen; choice: Choice; offers: Player[]; state: RemoteState | null };
export const NO_ROOM: Room = { seen: NO_LINK, choice: { is: "none" }, offers: [], state: null };

const PICK: Choice = { is: "pick" };

/** How long the PC that made a code has to answer. */
export const ASK_MS = 3000;

/** A phone's side of the remote, for useSyncExternalStore: finds its player, follows it and talks to it alone. */
export function phoneRoom(open: OpenWire, { owner, guest, want: first, code, keep, shut, now = Date.now }: Opts) {
  const watchers = new Set<() => void>();
  const wire = open({ owner, side: "phone", about: { role: "phone", to: "" }, hear, tick, every: HEARTBEAT_MS });
  let room = { ...NO_ROOM, seen: wire.get() };
  let want = first;
  let asked = want ? "" : code;
  let until = 0;
  let picking = false;
  let target: Player | null = null;
  let halt = () => {};

  function show(next: Partial<Room>) {
    room = { ...room, ...next };
    watchers.forEach((changed) => changed());
  }

  function post(cmd: RemoteCmd) {
    if (!target) return;
    if (target.dev) wire.send("do", { ...cmd, to: target.key });
    else wire.send("cmd", cmd);
  }

  /** Works out the choice again after the channel, the answer or the person changed something. */
  function settle() {
    const seen = wire.get();
    if (seen.link === "refused" || seen.link === "off") shut();
    // Until we know who is there, the choice and the last song stay as they were.
    if (!seen.met) return show({ seen });
    if (asked) {
      until ||= now() + ASK_MS;
      if (now() >= until) asked = "";
    }
    picking &&= seen.players.length > 1;
    const choice = picking ? PICK : choose({ players: seen.players, want, guest, asking: !!asked });
    const next = choice.is === "player" ? choice.player : null;
    const changed = next?.key !== target?.key;
    target = next;
    if (next && changed) {
      want = { key: next.key, dev: next.dev };
      asked = "";
      if (next.dev) keep(want);
    }
    show({ seen, choice, offers: offered(seen.players, choice, want, guest), ...(changed && { state: null }) });
    if (!changed) return;
    wire.tell({ role: "phone", to: next?.dev ? next.key : "" });
    post({ t: "hello" });
  }

  function ask() {
    if (asked && wire.get().met) wire.send("who", { code: asked });
  }

  function tick() {
    ask();
    if (asked) settle();
    if (now() - (room.state?.at ?? 0) > OFFLINE_AFTER_MS) post({ t: "hello" });
  }

  function hear(event: string, payload: unknown) {
    if (!payload || typeof payload !== "object") return;
    const msg = payload as Record<string, unknown>;
    if (event === "mine") {
      const from = wire.get().players.find((p) => p.dev && p.key === msg.from);
      if (!asked || msg.code !== asked || !from) return;
      want = { key: from.key, dev: from.dev };
      settle();
      return;
    }
    // Old players don't say who they are. New ones always do, also in the messages meant for old phones.
    const ours = target && (target.dev ? event === "now" && msg.from === target.key : event === "state" && msg.from === undefined);
    const state = ours ? parseState(payload) : null;
    if (state) show({ state });
  }

  return {
    get: () => room,
    send: post,
    /** The person picks a player. */
    pick(player: Player) {
      want = { key: player.key, dev: player.dev };
      asked = "";
      picking = false;
      settle();
    },
    /** The person wants to pick another player. Only for the account's own phones. */
    change() {
      picking = !guest;
      settle();
    },
    /** Shows a change at once, before the player confirms it. */
    guess(change: Partial<RemoteState>) {
      if (room.state) show({ state: { ...room.state, ...change } });
    },
    subscribe(changed: () => void) {
      watchers.add(changed);
      const met = () => {
        const before = room.seen.met;
        settle();
        if (!before) ask();
      };
      if (watchers.size === 1) halt = wire.subscribe(met);
      return () => {
        watchers.delete(changed);
        if (watchers.size) return;
        halt();
        target = null;
        room = { ...room, seen: wire.get(), state: null };
      };
    },
  };
}
