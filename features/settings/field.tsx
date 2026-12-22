import type { ReactNode } from "react";
import { Inp } from "@/shared/ui";
import { Pick, type PickProps } from "@/shared/ui/pick";

export function Field({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) {
  return (
    <label className="pref-field">
      <span>
        {name}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

/** A Field holding a dropdown. Not a `<label>`, because Pick names itself and must not sit in one. */
export function Choice<T extends string>({ name, hint, ...pick }: { name: string; hint?: string } & Omit<PickProps<T>, "label">) {
  return (
    <div className="pref-field">
      <span>
        {name}
        {hint && <small>{hint}</small>}
      </span>
      <Pick label={name} {...pick} />
    </div>
  );
}

/** Round color swatches with a free color picker at the end. */
export function Colors({
  name,
  hint,
  list,
  value,
  onPick,
}: {
  name: string;
  hint?: string;
  list: readonly string[];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <div className="pref-stack" role="group" aria-label={name}>
      <span>
        {name}
        {hint && <small>{hint}</small>}
      </span>
      <div className="pref-actions">
        {list.map((color) => (
          <button
            key={color}
            type="button"
            style={{ backgroundColor: color }}
            className="pref-swatch"
            aria-label={color}
            aria-pressed={value === color}
            onClick={() => onPick(color)}
          />
        ))}
        <Inp type="color" aria-label={"Custom " + name} value={value} onChange={(ev) => onPick(ev.target.value)} />
      </div>
    </div>
  );
}
