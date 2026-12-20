import type { ReactNode } from "react";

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
