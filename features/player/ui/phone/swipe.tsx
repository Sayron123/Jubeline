import { useState, type PointerEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronUp, Pointer, Shuffle } from "lucide-react";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { makeSwipe, type Way } from "../../lib/swipe";

type Props = {
  /** The song's id. Another one brings in a new card. */
  id: string;
  /** The song before, named only where swiping up leads nowhere. */
  before: string | null;
  /** What a swipe up brings. Null on the last song. */
  next: Track | "random" | null;
  /** Goes to another song. False if there is none that way. */
  onGo: (way: Way) => boolean;
  /** Opens Search, on the last song. */
  onFind: () => void;
  children: ReactNode;
};

const SEEN = "jubeline:swipe-seen";
/** Also holds where the browser blocks its storage, until the page is closed. */
let seen = false;

function demoSeen() {
  try {
    return seen || localStorage.getItem(SEEN) === "1";
  } catch {
    return seen;
  }
}

/** How the page works, shown until the person closes it or swipes. */
function Demo({ onClose }: { onClose: () => void }) {
  return (
    <div className="ph-demo" role="group" aria-label="How to swipe">
      <div className="ph-demo-ways">
        <span className="ph-demo-hand">
          <Icn icon={Pointer} size={44} />
        </span>
        <p>
          <Icn icon={ArrowUp} size={18} /> Swipe up: next song
        </p>
        <p>
          <Icn icon={ArrowDown} size={18} /> Swipe down: the one before
        </p>
      </div>
      <button type="button" className="btn solid" onClick={onClose}>
        Got it
      </button>
    </div>
  );
}

/** The top of the next card, at the bottom of this one. Pressing it does the same as a swipe up. */
function NextCard({ next, onPress }: { next: Track | "random"; onPress: () => void }) {
  const random = next === "random";
  return (
    <button type="button" className="ph-after" onClick={onPress}>
      <span className="ph-after-pic">{random ? <Icn icon={Shuffle} size={26} /> : <img src={next.thumb} alt="" width={144} height={81} decoding="async" />}</span>
      <span className="ph-after-text">
        <small>Up next</small>
        <strong>{random ? "A random song" : next.title}</strong>
        <small>{random ? "Shuffle is on" : next.channel}</small>
      </span>
      <Icn icon={ChevronUp} size={20} />
    </button>
  );
}

/**
 * One song at a time: swipe up for the next, down for the one before. The card lies under the video and never over it,
 * because YouTube allows nothing on top and its player keeps every touch on the video for itself. The buttons do the
 * same as the swipes, for people who can't swipe.
 */
export default function SwipePage({ id, before, next, onGo, onFind, children }: Props) {
  const [finger] = useState(makeSwipe);
  const [way, setWay] = useState<Way>();
  const [demo, setDemo] = useState(() => !demoSeen());

  const closeDemo = () => {
    seen = true;
    try {
      localStorage.setItem(SEEN, "1");
    } catch {}
    setDemo(false);
  };
  const go = (to: Way) => {
    if (onGo(to)) setWay(to);
  };

  /** The card's place is written to the DOM, so a movement never renders the player. */
  const pull = (ev: PointerEvent<HTMLElement>, by: number | null) => {
    ev.currentTarget.toggleAttribute("data-held", by !== null);
    ev.currentTarget.style.setProperty("--pull", `${by ?? 0}px`);
  };

  return (
    <section
      className="ph-swipe"
      aria-label="One song at a time"
      onPointerDown={(ev) => {
        // A slider has its own use for a finger.
        if (ev.button || (ev.target as Element).closest("input")) return;
        finger.start(ev.pointerId, ev.clientX, ev.clientY, ev.timeStamp);
      }}
      onPointerMove={(ev) => {
        const by = finger.move(ev.pointerId, ev.clientX, ev.clientY);
        if (by === null) return;
        // From here on it is a swipe, so a button under the finger is not pressed.
        ev.currentTarget.setPointerCapture(ev.pointerId);
        pull(ev, by);
      }}
      onPointerUp={(ev) => {
        const to = finger.end(ev.pointerId, ev.clientY, ev.timeStamp);
        pull(ev, null);
        if (!to) return;
        if (demo) closeDemo();
        go(to);
      }}
      onPointerCancel={(ev) => {
        finger.cancel();
        pull(ev, null);
      }}
    >
      <div className="ph-card" key={id} data-way={way} inert={demo}>
        {before && (
          <button type="button" className="ph-before" onClick={() => go("prev")}>
            <Icn icon={ChevronUp} size={18} />
            <span>{before}</span>
          </button>
        )}
        <div className="ph-one">{children}</div>
        {next ? (
          <NextCard next={next} onPress={() => go("next")} />
        ) : (
          <div className="ph-last">
            <p>{before ? "This is the last song" : "This is the only song in the queue"}</p>
            <Btn onClick={onFind}>Find more songs</Btn>
          </div>
        )}
      </div>
      {demo && <Demo onClose={closeDemo} />}
    </section>
  );
}
