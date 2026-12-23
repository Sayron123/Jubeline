/** Who is on a remote channel, read from its presence. Anyone allowed on the channel can write these, so all of it is checked. */

/** A player that can be controlled. */
export type Player = {
  /** Its address on the channel. New each time it connects. */
  key: string;
  /** Stays the same for one browser or app install. "" for Jubeline 0.2.0 and older, which can't be told apart. */
  dev: string;
  name: string;
};
/** A connected remote. `to` is the player it controls. `old` is Jubeline 0.2.0 and older, which talks to every player. */
export type Phone = { key: string; to: string; old: boolean };

export type Want = { key: string; dev: string };

/** What a phone's remote does with the players it sees. */
export type Choice =
  | { is: "player"; player: Player }
  /** Nobody is there. */
  | { is: "none" }
  /** The PC this phone wants is not there, but others are. */
  | { is: "gone" }
  /** Several are there: the person picks. */
  | { is: "pick" }
  /** Waiting for the PC that made the code to answer. */
  | { is: "ask" }
  /** Several are there, and this phone may only know the one that gave it a code. */
  | { is: "code" }
  /** Several old players are there. They can't be told apart. */
  | { is: "old" };

export const OLD_NAME = "Older Jubeline";
const PLAYER_KEY = /^pc-[a-z0-9]{0,16}$/;
const PHONE_KEY = /^phone-[a-z0-9]{0,16}$/;
const DEV = /^[a-z0-9]{8,32}$/;
const MOST = 20;

/** A name safe to show: one short line, without control or text-direction characters. */
export function cleanName(raw: unknown): string {
  const text = typeof raw === "string" ? raw.slice(0, 200).replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim() : "";
  return Array.from(text).slice(0, 40).join("").trim() || "PC";
}

/** Reads the channel's presence state. Unknown or broken entries are left out. */
export function readRoom(raw: unknown): { players: Player[]; phones: Phone[] } {
  const players: Player[] = [];
  const phones: Phone[] = [];
  if (!raw || typeof raw !== "object") return { players, phones };
  for (const [key, list] of Object.entries(raw)) {
    // One key holds one entry, or for a moment two while it is being updated. The last is the newest.
    const last: unknown = Array.isArray(list) ? list.at(-1) : null;
    const meta = (last && typeof last === "object" ? last : {}) as Record<string, unknown>;
    const dev = typeof meta.dev === "string" && DEV.test(meta.dev) ? meta.dev : "";
    if (PLAYER_KEY.test(key)) players.push({ key, dev, name: dev ? cleanName(meta.name) : OLD_NAME });
    else if (PHONE_KEY.test(key)) {
      const to = typeof meta.to === "string" && PLAYER_KEY.test(meta.to) ? meta.to : "";
      phones.push({ key, to, old: typeof meta.to !== "string" });
    }
  }
  players.sort((a, b) => (a.key < b.key ? -1 : 1));
  return { players: named(players.slice(0, MOST)), phones: phones.slice(0, MOST) };
}

/** Players with the same name get a short mark. The PC shows its own name too, so people can match them. */
function named(players: Player[]): Player[] {
  const twice = (name: string) => players.filter((p) => p.name === name).length > 1;
  return players.map((p) => (p.dev && twice(p.name) ? { ...p, name: `${p.name} · ${p.key.slice(3, 6).toUpperCase()}` } : p));
}

/** Whether `key` is the only player there. Messages from old phones name no player, so only then are they safe to obey. */
export const alone = (players: Player[], key: string) => !!key && players.length === 1 && players[0].key === key;

/**
 * Which player a phone controls. It never switches to another device by itself.
 *
 * @param want - the player chosen before, if any
 * @param guest - this phone was let in by a code, so it must not be offered the account's other players
 * @param asking - a code was just used and the PC that made it has not answered yet
 */
export function choose({ players, want, guest, asking }: { players: Player[]; want: Want | null; guest: boolean; asking: boolean }): Choice {
  const old = players.filter((p) => !p.dev);
  const use = (player: Player): Choice => (player.dev || old.length === 1 ? { is: "player", player } : { is: "old" });

  if (want) {
    const same = players.find((p) => p.key === want.key);
    if (same) return use(same);
    // The same PC after a reload has a new address.
    const back = want.dev ? players.filter((p) => p.dev === want.dev) : [];
    if (back.length === 1) return use(back[0]);
    if (back.length > 1) return { is: "pick" };
    if (want.dev) return { is: players.length ? "gone" : "none" };
    // An old player's new address can't be recognised, so it is chosen again like on a first visit.
  }
  if (!players.length) return { is: "none" };
  const only = players.length === 1 ? players[0] : null;
  if (only && (!asking || !only.dev)) return use(only);
  if (asking) return { is: "ask" };
  if (old.length === players.length || (guest && old.length)) return { is: "old" };
  return { is: guest ? "code" : "pick" };
}

/** The players a phone may show in a list, given its choice. */
export function offered(players: Player[], { is }: Choice, want: Want | null, guest: boolean): Player[] {
  const old = players.filter((p) => !p.dev).length;
  if (is !== "pick" && is !== "gone") return [];
  const seen = guest ? players.filter((p) => !!want?.dev && p.dev === want.dev) : players;
  return seen.filter((p) => p.dev || old === 1);
}

/** The players the pop-up is about: known PCs that were not answered in this visit. */
export const toAsk = (players: Player[], answered: readonly string[]) => players.filter((p) => p.dev && !answered.includes(p.dev));
