import { useState, useSyncExternalStore } from "react";
import { fmtTime } from "@/shared/lib/format";
import { Slider } from "@/shared/ui";
import type { Clock } from "../lib/clock";

export const useClock = (clock: Clock) => useSyncExternalStore(clock.subscribe, clock.get, clock.get);

type Props = {
  clock: Clock;
  /** Nothing is loaded that could be moved. */
  off: boolean;
  onSeek: (to: number) => void;
};

/** The time, the bar and the length. Apart from the pop-out window, the only part that renders on each tick of the clock. */
export default function Seek({ clock, off, onSeek }: Props) {
  const { time, duration } = useClock(clock);
  // Where the thumb is held. The song moves there when it is let go.
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? time;
  const end = Math.max(1, Math.floor(duration));

  function commit() {
    if (held !== null) onSeek(held);
    setHeld(null);
  }

  return (
    <div className="seek">
      <span>{fmtTime(at)}</span>
      <Slider
        aria-label="Seek"
        aria-valuetext={`${fmtTime(at)} of ${fmtTime(duration)}`}
        min={0}
        max={end}
        value={Math.min(Math.floor(at), end)}
        onChange={(ev) => setHeld(Number(ev.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        disabled={off || !duration}
      />
      <span>{fmtTime(duration)}</span>
    </div>
  );
}
