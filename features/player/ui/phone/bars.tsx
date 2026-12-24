import type { CSSProperties, Ref } from "react";
import { History, House, Library, MessageCircle, Pause, Play, Search, Settings, SkipBack, SkipForward, UserRound } from "lucide-react";
import { MascotArt } from "@/features/mas/mas";
import { mascotWidth, type MascotState } from "@/features/mas/prefs";
import { useCfg } from "@/features/settings/provider";
import type { Track } from "@/shared/lib/types";
import { Icn } from "@/shared/ui";
import { pageOf, type Page, type View } from "../../lib/phone";
import { FullButton } from "../full";
import { SizeButton } from "../size";
import Tool from "../tool";
import type { Bar } from "./tuck";

const TITLES: Record<Page, string> = { home: "Home", search: "Search", library: "Library", puff: "Puff", account: "Account" };
export const titleOf = (view: View) => TITLES[pageOf(view)];

const here = (yes: boolean) => (yes ? ("page" as const) : undefined);

type TopProps = {
  view: View;
  /** There is a video on the page. */
  video: boolean;
  /** The video can be made small (../../lib/size.ts). */
  sizable: boolean;
  onGo: (view: View) => void;
  gear: Ref<HTMLButtonElement>;
  settings: boolean;
  onSettings: () => void;
};

/**
 * The title of the page, with History, Account and Settings beside it. Home has the video's buttons next to the song.
 * Small video is here only on a phone held sideways, the one place where it changes the other pages (styles/size.css).
 */
export function TopBar({ view, video, sizable, onGo, gear, settings, onSettings }: TopProps) {
  return (
    <header className="ph-top">
      <h1>{titleOf(view)}</h1>
      <SizeButton offered={sizable && view !== "home"} />
      <FullButton video={video && view !== "home"} />
      <Tool name="History" icon={History} aria-current={here(view === "history")} onClick={() => onGo("history")} />
      <Tool name="Account" icon={UserRound} aria-current={here(view === "account")} onClick={() => onGo("account")} />
      <Tool name="Settings" icon={Settings} ref={gear} aria-expanded={settings} onClick={onSettings} />
    </header>
  );
}

const MAIN = [
  ["home", "Home", House],
  ["search", "Search", Search],
  ["library", "Library", Library],
] as const;

/** A bottom button's place in the bar: a column, or a row on a phone held sideways. */
const cell = (i: number) => ({ "--at": i + 1 }) as CSSProperties;

type NavProps = {
  view: View;
  onGo: (view: View) => void;
  onChat: () => void;
  mood: MascotState;
  /** The chat shows a large Puff already, so the button gets a plain icon. */
  calm: boolean;
};

/** The main pages, and Puff's chat unless Puff is turned off in Settings. */
export function BottomBar({ view, onGo, onChat, mood, calm }: NavProps) {
  const {
    cfg: { puff, mas },
  } = useCfg();
  const page = pageOf(view);
  const at = [...MAIN.map(([id]) => id), ...(puff ? ["puff"] : [])].indexOf(page);
  return (
    <nav className="ph-nav" aria-label="Main">
      {/* The pill behind the chosen button. One element, so it glides from button to button. */}
      <div className="ph-glide" aria-hidden="true" style={{ "--i": Math.max(0, at), opacity: at < 0 ? 0 : 1 } as CSSProperties}>
        <span />
        <em>&nbsp;</em>
      </div>
      {MAIN.map(([id, name, icon], i) => (
        <button key={id} type="button" style={cell(i)} aria-current={here(page === id)} onClick={() => onGo(id)}>
          <span>
            <Icn icon={icon} size={22} />
          </span>
          {name}
        </button>
      ))}
      {puff && (
        <button type="button" style={cell(MAIN.length)} aria-label="Puff, chat" aria-current={here(page === "puff")} onClick={onChat}>
          <span>
            {mas.visible && !calm ? (
              <i style={{ width: mascotWidth(mas.size, true) }}>
                <MascotArt state={mood} />
              </i>
            ) : (
              <Icn icon={MessageCircle} size={22} />
            )}
          </span>
          Puff
        </button>
      )}
    </nav>
  );
}

type MiniProps = {
  bar: Bar;
  track: Track;
  playing: boolean;
  ready: boolean;
  onOpen: () => void;
  onPrev: () => void;
  onToggle: () => void;
  onNext: () => void;
};

/** The song on every page except Home. A finger that swipes up hides it, and a small handle stays in its place. */
export function MiniBar({ bar, track, playing, ready, onOpen, onPrev, onToggle, onNext }: MiniProps) {
  return (
    <div className="ph-dock" ref={bar.fit}>
      <section className="ph-mini" aria-label="Now playing">
        <button type="button" className="ph-mini-song" aria-label={`Open the player: ${track.title}`} onClick={onOpen}>
          <img src={track.thumb} alt="" width={44} height={44} />
          <span>
            <strong>{track.title}</strong>
            <small>{track.channel}</small>
          </span>
        </button>
        <Tool name="Previous" icon={SkipBack} onClick={onPrev} />
        <Tool name={playing ? "Pause" : "Start"} icon={playing ? Pause : Play} className="main-play" disabled={!ready} onClick={onToggle} />
        <Tool name="Next" icon={SkipForward} onClick={onNext} />
      </section>
      <button type="button" className="ph-peek" aria-label="Show the song bar" onClick={bar.show} />
    </div>
  );
}
