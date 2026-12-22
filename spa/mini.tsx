import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Maximize2, X } from "lucide-react";
import "@fontsource-variable/inter";
import "@/app/globals.css";
import "@/styles/tokens.css";
import "@/styles/glass.css";
import "@/styles/player.css";
import { invoke } from "@/features/dev/bridge";
import { grab } from "@/features/dev/window";
import { ASK_MS, CHANNEL, parseMiniState, type MiniCmd, type MiniMsg, type MiniState } from "@/features/player/lib/mini-link";
import { MiniDeck } from "@/features/player/ui/mini";
import { defaults, type Cfg } from "@/features/settings/cfg";
import { MirrorPrefs } from "@/features/settings/provider";
import { clean } from "@/features/settings/safe";
import { Icn } from "@/shared/ui";

/*
 * The desktop mini player window (desktop/src-tauri/src/mini.rs). It holds no YouTube player and no library:
 * it shows what the main window reports and sends it button presses (see features/player/lib/mini-link.ts).
 */

type Mirror = { state: MiniState; cfg: Cfg };
let mirror: Mirror | null = null;
let channel: BroadcastChannel | null = null;
let notify = () => {};

/**
 * The main window's settings, with Puff drawn the cheap way: "smooth" repaints the canvas on every frame,
 * and a second window doing that at a high refresh rate starves the YouTube video in the main window
 * (measured: it played 2 of 29 seconds with the mini open, 29 of 29 with it closed).
 */
const cheapPuff = (cfg: Cfg): Cfg => ({ ...cfg, mas: { ...cfg.mas, look: "sprites" } });

function subscribe(changed: () => void) {
  const own = new BroadcastChannel(CHANNEL);
  channel = own;
  notify = changed;
  own.onmessage = (ev: MessageEvent<unknown>) => {
    const msg = ev.data as Partial<MiniMsg> | null;
    if (msg?.t !== "state") return;
    const state = parseMiniState(msg.state);
    if (!state) return;
    mirror = { state, cfg: cheapPuff(clean(msg.cfg)) };
    changed();
  };
  const ask = () => own.postMessage({ t: "ask" } satisfies MiniMsg);
  ask();
  const timer = setInterval(ask, ASK_MS);
  return () => {
    clearInterval(timer);
    own.close();
    if (channel === own) channel = null;
  };
}

/**
 * Sends a button press to the main window. `shown` updates this window at once, so a slider does not jump
 * back while the answer is on its way; the next answer replaces it either way.
 */
function send(cmd: MiniCmd, shown?: Partial<MiniState>) {
  channel?.postMessage({ t: "cmd", cmd } satisfies MiniMsg);
  if (mirror && shown) {
    mirror = { ...mirror, state: { ...mirror.state, ...shown } };
    notify();
  }
}

const idle: MiniState = {
  playing: false,
  track: null,
  time: 0,
  duration: 0,
  volume: 0,
  shuffle: false,
  repeat: "off",
  liked: false,
};

function MiniApp() {
  const now = useSyncExternalStore(subscribe, () => mirror, () => null);
  const s = now?.state ?? idle;
  return (
    <MirrorPrefs cfg={now?.cfg ?? defaults}>
      <MiniDeck
        solo
        {...s}
        onToggle={() => send({ t: "toggle" })}
        onPrev={() => send({ t: "prev" })}
        onNext={() => send({ t: "next" })}
        onLike={() => send({ t: "like" })}
        onShuffle={() => send({ t: "shuffle", on: !s.shuffle }, { shuffle: !s.shuffle })}
        onRepeat={() => {
          const mode = s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off";
          send({ t: "repeat", mode }, { repeat: mode });
        }}
        onVolume={(set) => send({ t: "volume", set }, { volume: set })}
        onGrab={(ev) => grab(ev, false)}
        bar={
          <div className="window-actions">
            <button type="button" className="tool" title="Open the full player" aria-label="Open the full player" onClick={() => void invoke("show_main")}>
              <Icn icon={Maximize2} />
            </button>
            <button type="button" className="tool" title="Close mini player" aria-label="Close mini player" onClick={() => void invoke("close")}>
              <Icn icon={X} />
            </button>
          </div>
        }
      />
    </MirrorPrefs>
  );
}

createRoot(document.getElementById("root")!).render(<MiniApp />);
