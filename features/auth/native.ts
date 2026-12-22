import { desktop, invoke } from "@/features/dev/bridge";
import { receiveLink, resumeSignIn } from "./flow";
import { getSupabase } from "./supabase";

/** The Capacitor plugins from mobile/package.json. The native shell adds them to the page. */
type Plugins = {
  App: {
    addListener: (event: "appUrlOpen", heard: (ev: { url: string }) => void) => unknown;
    getLaunchUrl: () => Promise<{ url?: string } | undefined>;
  };
  Browser: { open: (options: { url: string }) => Promise<void>; close: () => Promise<void> };
};

type Capacitor = { Plugins: Plugins; getPlatform: () => string };

const capacitor = () => (window as Window & { Capacitor?: Capacitor }).Capacitor;

/** Opens a page in the system browser on desktop, or the platform's secure browser tab on a phone. */
export async function openBrowser(url: string) {
  const phone = capacitor();
  if (phone) return phone.Plugins.Browser.open({ url });
  // desktop/src-tauri/src/site.rs sends new windows to the system browser.
  window.open(url, "_blank", "noopener");
}

/** Listens for the links that end a browser sign-in, including the one that started the app. Call once. */
export function listenForSignIn() {
  const sb = getSupabase();
  if (!sb) return;
  const phone = capacitor();
  const heard = async (link: string | null | undefined) => {
    if (!link || !(await receiveLink(sb, link))) return;
    // Android closes its tab when the link opens the app. Closing it again could reopen it.
    if (phone?.getPlatform() === "ios") await phone.Plugins.Browser.close().catch(() => {});
  };

  resumeSignIn();
  if (phone) {
    phone.Plugins.App.addListener("appUrlOpen", (ev) => void heard(ev.url));
    void phone.Plugins.App.getLaunchUrl().then((launch) => heard(launch?.url));
  } else if (desktop()) {
    const take = () => void invoke<string | null>("take_link").then(heard);
    window.addEventListener("jubeline-link", take);
    take();
  }
}
