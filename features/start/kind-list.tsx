import { useId } from "react";
import { Check } from "lucide-react";
import { Icn } from "@/shared/ui";
import { KINDS } from "./kinds";
import { toggleKind, useChosen } from "./use-chosen";

const GROUPS = [
  { name: "Music", kinds: KINDS.filter((k) => !k.other) },
  { name: "More than music", kinds: KINDS.filter((k) => k.other) },
];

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
            <button type="button" aria-pressed={chosen.includes(k.id)} onClick={() => toggleKind(k.id)}>
              {k.name}
              <Icn icon={Check} size={16} strokeWidth={2.4} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  ));
}
