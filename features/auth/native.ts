import { desktop, invoke } from "@/features/dev/bridge";
import { receiveLink, resumeSignIn } from "./flow";
import { getSupabase } from "./supabase";

/** Opens a page in the system browser. desktop/src-tauri/src/site.rs sends new windows there. */
export async function openBrowser(url: string) {
  window.open(url, "_blank", "noopener");
}

/** Listens for the links that end a browser sign-in, including the one that started the app. Call once. */
export function listenForSignIn() {
  const sb = getSupabase();
  if (!sb || !desktop()) return;
  const take = () =>
    void invoke<string | null>("take_link").then((link) => {
      if (link) void receiveLink(sb, link);
    });

  resumeSignIn();
  window.addEventListener("jubeline-link", take);
  take();
}
