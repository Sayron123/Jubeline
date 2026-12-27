import { useId, useRef, useState } from "react";
import { KINDS, type Kind } from "./kinds";
import { toggleKind, useChosen } from "./use-chosen";

const GROUPS = [
  { name: "Music", kinds: KINDS.filter((k) => !k.other) },
  { name: "More than music", kinds: KINDS.filter((k) => k.other) },
];

/** The two strokes of the tick. The long one is twice the short one, which styles/start.css counts on. */
const TICK = "M4.4 13.2 9.4 18.4 19.6 7";
/** A little longer than the longest movement in styles/start.css. */
const DONE = 650;

/**
 * One kind. As with Like (features/player/ui/like.tsx), only a press sets `data-pop`, which styles/start.css animates,
 * so what was chosen before shows its finished tick at once. The bubbles are there only while they fly.
 */
function KindButton({ kind, on }: { kind: Kind; on: boolean }) {
  const [pop, setPop] = useState<"in" | "out">();
  const timer = useRef(0);
  function press() {
    toggleKind(kind.id);
    setPop(on ? "out" : "in");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPop(undefined), DONE);
  }
  return (
    <button type="button" aria-pressed={on} data-pop={pop} onClick={press}>
      {kind.name}
      <svg className="tick" viewBox="0 0 24 24" aria-hidden>
        {pop === "in" && [0, 1, 2, 3, 4].map((i) => <circle key={i} cx={12} cy={12} r={3.4} />)}
        <g>
          <path d={TICK} pathLength={1} />
          <path d={TICK} pathLength={1} />
        </g>
      </svg>
    </button>
  );
}

/** All kinds in two groups. A press chooses one, and another press takes it away. */
export default function KindList() {
  const chosen = useChosen();
  const id = useId();
  return GROUPS.map(({ name, kinds }, i) => (
    <div key={name} className="kind-group" role="group" aria-labelledby={`${id}-${i}`}>
      <p id={`${id}-${i}`}>{name}</p>
      <ul>
        {kinds.map((k) => (
          <li key={k.id}>
            <KindButton kind={k} on={chosen.includes(k.id)} />
          </li>
        ))}
      </ul>
    </div>
  ));
}
