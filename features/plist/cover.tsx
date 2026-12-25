import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import { Btn, Icn } from "@/shared/ui";
import type { Plist } from "@/shared/lib/types";
import Modal from "./modal";
import { hasRoom, setPicture } from "./picture";
import { readPicture } from "./read-picture";

const FULL = "This device has no room for more playlist pictures. Remove one from another playlist first.";

type Props = {
  pl: Plist;
  lists: Plist[];
  update: (change: (all: Plist[]) => Plist[]) => void;
  notify: (msg: string) => void;
};

const label = (pl: Plist) => (pl.picture ? "Change picture" : "Add picture");

/** The open playlist's picture. Pressing it opens the window to change or remove it. */
export default function Cover(props: Props) {
  const [open, setOpen] = useState(false);
  const { picture } = props.pl;
  return (
    <>
      <button type="button" className="pl-cover" title={label(props.pl)} aria-label={label(props.pl)} onClick={() => setOpen(true)}>
        {picture ? <img src={picture} alt="" /> : <Icn icon={ImagePlus} size={20} />}
      </button>
      {open && <Change {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Change({ pl, lists, update, notify, onClose }: Props & { onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function finish(picture: string | undefined, note: string) {
    update((all) => setPicture(all, pl.id, picture));
    notify(note);
    onClose();
  }

  async function choose(ev: ChangeEvent<HTMLInputElement>) {
    const chosen = ev.target.files?.[0];
    // Without this, choosing the same file again would do nothing.
    ev.target.value = "";
    if (!chosen) return;
    setBusy(true);
    setError("");
    const read = await readPicture(chosen);
    // The window was closed in the meantime.
    if (!file.current) return;
    setBusy(false);
    if ("error" in read) setError(read.error);
    else if (!hasRoom(lists, pl.id, read.picture)) setError(FULL);
    else finish(read.picture, `“${pl.name}” has a new picture.`);
  }

  return (
    <Modal title={label(pl)} onClose={onClose}>
      <div className="pl-cover-now">
        <span className="pl-cover">{pl.picture ? <img src={pl.picture} alt={`Picture of ${pl.name}`} /> : <Icn icon={ImagePlus} size={28} />}</span>
        <p className="hint">Choose a picture from this device. Jubeline uses the middle of it, as a square.</p>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" hidden onChange={choose} />
      <div className="row">
        <Btn className="solid" aria-disabled={busy} onClick={() => !busy && file.current?.click()}>
          {busy ? "Opening…" : "Choose picture"}
        </Btn>
        {pl.picture && (
          <Btn aria-disabled={busy} onClick={() => !busy && finish(undefined, `Removed the picture of “${pl.name}”.`)}>
            Remove picture
          </Btn>
        )}
      </div>
    </Modal>
  );
}
