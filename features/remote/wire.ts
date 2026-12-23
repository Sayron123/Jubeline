import type { Phone, Player } from "./players.ts";

export type Link = "off" | "connecting" | "on" | "error" | "refused";

/** `met` turns true once we know who else is there, so no players is a fact and not a guess. */
export type Seen = {
  link: Link;
  met: boolean;
  /** This side's own address, "" before it connects. */
  key: string;
  players: Player[];
  phones: Phone[];
};

export const NO_LINK: Seen = { link: "off", met: false, key: "", players: [], phones: [] };

/** "watch" sees who is there and stays unseen: it sends nothing. */
export type Side = "pc" | "phone" | "watch";

/**
 * Messages, by who hears them. Jubeline 0.2.0 knows only `cmd` and `state`, which name no player. The others
 * have their own names, because an old player would obey a `cmd` meant for another one.
 */
export const HEARS: Record<Side, string[]> = {
  pc: ["cmd", "do", "who"],
  phone: ["state", "now", "mine"],
  watch: [],
};

export type WireOpts = {
  /** The PC's user id, which names the channel. Null keeps the link off. */
  owner: string | null;
  side: Side;
  /** What the others see about this side. */
  about?: object;
  /** A message from the other side. Not checked: parse it. */
  hear?: (event: string, payload: unknown) => void;
  tick?: () => void;
  every?: number;
};

export type Wire = {
  get: () => Seen;
  send: (event: string, payload: object) => void;
  /** Changes what the others see about this side. */
  tell: (about: object) => void;
  subscribe: (changed: () => void) => () => void;
};
export type OpenWire = (opts: WireOpts) => Wire;
