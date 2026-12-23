import type { Control } from "./types.ts";

export type BasicIntent =
  | { type: "control"; command: Control; reply: string }
  | { type: "volume"; set?: number; delta?: number; reply: string }
  | { type: "song"; query: string; mode: "now" | "queue" };

export const HELP = "Try: next, previous, pause, resume, louder, quieter, volume 40, shuffle, repeat, clear queue, play <song>, queue <song>.";

const STEP = 15;

function clean(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"]/g, "")
    .replace(/^\s*(hey |hi |ok |okay )?puff[,:!]?\s*/, "")
    .replace(/^(please|can you|could you|can u)\s+/, "")
    .replace(/\s+(please|pls|for me)\s*[.!?]*$/, "")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CONTROL_RULES: [RegExp, Control, string][] = [
  [/^(play )?(the )?next( song| track| one)?$|^skip( this| the)?( song| track)?$/, "next", "Skipping."],
  [/^(play )?(the )?(previous|prev|last)( song| track| one)?$|^go back$|^back$/, "previous", "Going back."],
  [/^(pause|stop|hold on|pause( the)? (music|song))$/, "pause", "Paused."],
  [/^(play|resume|continue|unpause|keep playing|play (the )?music)$/, "resume", "Playing."],
  [/^(shuffle|shuffle on|turn on shuffle|shuffle( the)? (queue|songs))$/, "shuffle_on", "Shuffle on."],
  [/^(shuffle off|no shuffle|stop shuffling|turn off shuffle)$/, "shuffle_off", "Shuffle off."],
  [/^(repeat off|stop repeating|no repeat|turn off repeat|loop off)$/, "repeat_off", "Repeat off."],
  [/^(repeat|repeat all|loop|loop all|repeat( the)? queue)$/, "repeat_all", "Repeating the queue."],
  [/^(repeat (one|song|this|this song|track)|loop (this|this song|song|one))$/, "repeat_one", "Repeating this song."],
  [/^(clear|empty)( the)? queue$/, "clear_queue", "Queue cleared."],
];

/** Words in front of the verb that only make a request polite. */
const OPENER =
  /^(?:(?:hello|hey|hi|okay|ok|so|um+|uh+|erm|hmm+|puff|please|pls|(?:can|could|would|will) (?:you|u))(?![\w'])[\s,.:!…-]*)+(?=(?:play|queue|add|put on)\b)/;

/**
 * The request as "play X", "queue X" or "add X" with polite words and hesitations taken off its two
 * ends only. The middle is left alone, so a title like "Can You Feel the Love Tonight" stays whole.
 * @returns the lower-case request; unchanged words when it does not start like a song request
 */
function songText(text: string): string {
  let t = text
    .toLowerCase()
    .replace(/[“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(OPENER, "")
    .replace(/[\s.!?]+$/, "")
    .replace(/^(play|queue|add|put on) (?:(?:um+|uh+|erm|hmm+)(?![\w'])[\s,.…-]*)+/, "$1 ");
  for (;;) {
    const tail = t.match(/^(.*?[^\s,])[\s,]+(?:please|pls|for me|um+|uh+|erm)$/);
    // "Please Please Please" is a title: a "please" after a "please" stays.
    if (!tail || tail[1].endsWith("please")) return t;
    t = tail[1];
  }
}

/** A playback or volume command that needs no AI and no search, or null. */
function directCommand(t: string): BasicIntent | null {
  for (const [re, command, reply] of CONTROL_RULES) {
    if (re.test(t)) return { type: "control", command, reply };
  }

  if (/^(louder|volume up|turn it up|turn up( the)?( volume)?|raise( the)? volume|increase( the)? volume|up)$/.test(t)) {
    return { type: "volume", delta: STEP, reply: "Louder." };
  }
  if (/^(quieter|softer|lower|volume down|turn it down|turn down( the)?( volume)?|lower( the)? volume|decrease( the)? volume|down)$/.test(t)) {
    return { type: "volume", delta: -STEP, reply: "Quieter." };
  }
  if (t === "mute") return { type: "volume", set: 0, reply: "Muted." };
  if (t === "unmute") return { type: "volume", set: 60, reply: "Volume at 60." };
  if (/^(max volume|volume (max|full)|full volume)$/.test(t)) return { type: "volume", set: 100, reply: "Volume at 100." };
  const v = t.match(/^(?:set )?(?:the )?volume (?:to |at )?(\d{1,3})%?$/);
  if (v) {
    const n = Math.min(100, Number(v[1]));
    return { type: "volume", set: n, reply: `Volume at ${n}.` };
  }

  return null;
}

/**
 * Reads a request without AI. Commands must be said plainly; song requests may be polite.
 * @param text - what the person typed or said
 * @returns the command or song search it asks for, or null when only the AI can tell
 */
export function parseBasic(text: string): BasicIntent | null {
  const t = clean(text);
  if (!t || t.length > 200) return null;
  const direct = directCommand(t);
  if (direct) return direct;

  let s = songText(text);
  const put = s.match(/^put on (.+)$/);
  // "hello, can you pause" or "put on shuffle" is not a song: leave it to the AI.
  if (put && directCommand(put[1])) return null;
  if (put) s = `play ${put[1]}`;
  if (directCommand(s)) return null;

  const q = s.match(/^(?:queue|add)(?: up)? (.{2,100}?)(?: to (?:the )?queue)?$/);
  if (q) return { type: "song", query: q[1], mode: "queue" };
  const p = s.match(/^play (.{2,100})$/);
  if (p) return { type: "song", query: p[1], mode: "now" };

  return null;
}
