import { useSyncExternalStore } from "react";
import { BackStep } from "../back";
import type { Sheet } from "./sheet";

/**
 * The sheet's handle, for a tap, the keyboard and screen readers. styles/phone.css hides it where the sheet has
 * one position only. With the sheet up, Back puts it down first.
 */
export function Grip({ sheet }: { sheet: Sheet }) {
  const up = useSyncExternalStore(sheet.subscribe, sheet.isUp, sheet.isUp);
  return (
    <>
      <button type="button" className="ph-grip" aria-label="Volume and queue" aria-expanded={up} onClick={() => sheet.set(!up)} />
      {up && <BackStep onBack={() => sheet.set(false)} />}
    </>
  );
}
