import { desktop, invoke } from "@/features/dev/bridge";
import { phonePlugin } from "@/features/player/hooks/plugin";
import { siteUrl } from "@/shared/lib/site";
import { RETURN } from "./callback";
import { receiveLink, resumeSignIn } from "./flow";
import { hearPhone } from "./phone";
import { getSupabase } from "./supabase";

const phone = phonePlugin("PhoneSignIn"); // SignInPlugin.java

/** Whether this app can get an answer back from the browser. The iPhone app and older Android apps can't. */
export const browserSignIn = () => desktop() || !!phone;

/**
 * Opens a sign-in page in the browser. On a computer desktop/src-tauri/src/site.rs sends new windows there.
 *
 * @param back - the address that the sign-in ends at
 */
export async function openBrowser(url: string, back: string) {
  if (phone) await phone.call("open", { url, back });
  else window.open(url, "_blank", "noopener");
}

/** Listens for the links that end a browser sign-in, including the one that started the app. Call once. */
export function listenForSignIn() {
  const sb = getSupabase();
  if (!sb || !browserSignIn()) return;
  if (phone) {
    resumeSignIn();
    phone.on("answer", (heard) => void hearPhone(sb, siteUrl(RETURN), heard as Parameters<typeof hearPhone>[2]));
    return;
  }
  const take = () =>
    void invoke<string | null>("take_link").then((link) => {
      if (link) void receiveLink(sb, link);
    });

  resumeSignIn();
  window.addEventListener("jubeline-link", take);
  take();
}
