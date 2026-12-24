import { useId, type ReactNode } from "react";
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
  children,
}: {
  title: string;
  onClose: () => void;
  /** A large window for reading, as Settings is. */
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <Dlg
      ref={show}
      className={wide ? "modal wide" : "modal"}
      aria-labelledby={id}
      onCancel={(ev) => {
        ev.preventDefault();
        onClose();
      }}
      onPointerDown={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <BackStep onBack={onClose} />
      <div className="modal-body">
        <header>
          <h3 id={id}>{title}</h3>
          <button type="button" className="tool" aria-label="Close" onClick={onClose}>
            <Icn icon={X} />
          </button>
        </header>
        {children}
      </div>
    </Dlg>
  );
}
