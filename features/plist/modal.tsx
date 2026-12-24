import { useId, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dlg, Icn } from "@/shared/ui";
import { BackStep } from "@/features/player/ui/back";

/** Outside the component, so the ref stays the same and the dialog opens once. Closing gives focus back. */
function show(el: HTMLDialogElement | null) {
  if (!el) return;
  if (!el.open) el.showModal();
  return () => el.close();
}

/** Mount it to open it. Escape, the close button and a press outside call `onClose`. */
export default function Modal({
  title,
  onClose,
  wide,
  locked,
  children,
}: {
  title: string;
  onClose: () => void;
  /** A large window for reading, as Settings is. */
  wide?: boolean;
  /** Nothing closes it: no close button, and Escape, Back and a press outside do nothing. */
  locked?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  // Back has already taken its step when it gets here, so a locked dialog puts a new one.
  const [held, setHeld] = useState(0);
  const close = locked ? () => {} : onClose;
  return (
    <Dlg
      ref={show}
      className={wide ? "modal wide" : "modal"}
      aria-labelledby={id}
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
      // Without it a browser closes the dialog on a second Escape, even when "cancel" was refused.
      closedby={locked ? "none" : undefined}
      onPointerDown={(ev) => {
        if (ev.target === ev.currentTarget) close();
      }}
    >
      <BackStep key={held} onBack={locked ? () => setHeld(held + 1) : onClose} />
      <div className="modal-body">
        <header>
          <h3 id={id}>{title}</h3>
          {!locked && (
            <button type="button" className="tool" aria-label="Close" onClick={onClose}>
              <Icn icon={X} />
            </button>
          )}
        </header>
        {children}
      </div>
    </Dlg>
  );
}
