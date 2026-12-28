import type { Auth } from "@/features/auth/auth";
import SignInForm from "@/features/auth/form";
import Modal from "@/features/plist/modal";
import { Btn } from "@/shared/ui";

const KEY = "jubeline:follow-asked";
/** Also holds where the browser blocks its storage, until the page is closed. */
let asked = false;

/** True once on each device: the first time a guest follows somebody. */
export function firstFollow(): boolean {
  if (asked) return false;
  asked = true;
  try {
    if (localStorage.getItem(KEY)) return false;
    localStorage.setItem(KEY, "1");
  } catch {}
  return true;
}

/** Says that following works without an account, and what signing in adds. The artist is followed already. */
export default function KeepFollows({ artist, auth, onClose }: { artist: string; auth: Auth; onClose: () => void }) {
  const skip = () => {
    auth.cancelBrowser(); // a sign-in left open in the browser must not switch accounts later
    onClose();
  };
  return (
    <Modal title={`You follow ${artist}`} onClose={skip}>
      <p className="hint">
        New videos are in <strong>Following</strong>. You don’t need an account for that: the artists you follow stay on this device. Sign in to have them on
        your other devices too.
      </p>
      <Btn onClick={skip}>Continue without an account</Btn>
      <SignInForm auth={auth} />
    </Modal>
  );
}
