import { useState, type PointerEvent, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import { Icn } from "@/shared/ui";
import { makeSwipe, type Way } from "../../lib/swipe";

type Props = {
  /** The song's id. Another one brings in a new card. */
  id: string;
  /** What comes after this song. */
  after: string;
  /** Goes to another song. False if there is none that way. */
  onGo: (way: Way) => boolean;
  children: ReactNode;
};

/**
 * One song at a time: swipe up for the next, down for the one before. The card lies under the video and never over it,
 * because YouTube allows nothing on top and its player keeps every touch on the video for itself. The buttons do the
 * same as the swipes, for people who can't swipe.
 */
export default function SwipePage({ id, after, onGo, children }: Props) {
  const [finger] = useState(makeSwipe);
  const [way, setWay] = useState<Way>();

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
        if (to && onGo(to)) setWay(to);
      }}
      onPointerCancel={(ev) => {
        finger.cancel();
        pull(ev, null);
      }}
    >
      <div className="ph-card" key={id} data-way={way}>
        <div className="ph-one">{children}</div>
        <p className="ph-after">
          <Icn icon={ChevronUp} size={18} />
          <span>{after}</span>
        </p>
      </div>
    </section>
  );
}
