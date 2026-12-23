import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@/app/globals.css";
import "@/styles/tokens.css";
import "@/styles/glass.css";
import LoginScreen from "@/features/auth/login";
import { signInNow } from "@/features/auth/flow";
import { listenForSignIn } from "@/features/auth/native";
import NativeBar from "@/features/dev/bar";
import Player from "@/features/player/ui/player";
import RemoteApp from "@/features/remote/remote";
import Settings from "@/features/settings/panel";
import { Prefs } from "@/features/settings/provider";
import { usePath } from "@/shared/nav";
import Sky from "@/shared/ui/sky";
import { playIntro } from "./intro";
import { bringOldData } from "./moved";

/** Same shell as app/layout.tsx, without the website's install prompt and service worker. */
function App() {
  const path = usePath();
  return (
    <Prefs>
      <Sky />
      <NativeBar />
      {path === "/login" ? (
        <LoginScreen />
      ) : path === "/remote" ? (
        <RemoteApp />
      ) : path === "/settings" ? (
        <main className="pref-page">
          <Settings />
        </main>
      ) : (
        <Player />
      )}
    </Prefs>
  );
}

const root = document.getElementById("root")!;
const endIntro = playIntro(root);

void bringOldData().then(() => {
  listenForSignIn();
  // Someone back from a sign-in in their browser is waiting for the result, not for a logo.
  if (signInNow().step !== "idle") endIntro();
  createRoot(root).render(<App />);
});
