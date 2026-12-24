/** The website's layout on a PC (styles/web.css): a sidebar, the chosen view, the video with its song, and one player bar. */
import type { ReactNode, Ref } from "react";
import { MessageCircle, Settings, UserRound, type LucideIcon } from "lucide-react";
import { MascotArt } from "@/features/mas/mas";
import { mascotWidth, type MascotState } from "@/features/mas/prefs";
import { useCfg } from "@/features/settings/provider";
import { Link } from "@/shared/nav";
import type { Track } from "@/shared/lib/types";
import { Icn } from "@/shared/ui";
import Brand from "@/shared/ui/brand";
import type { Tab } from "../lib/phone";

type ItemProps = {
  name: string;
  /** Read out in place of the name. It must start with the name. */
  label?: string;
  icon: ReactNode;
  on: boolean;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
};

/** An icon with its name. In a narrow window only the icon shows, and the name is the tooltip. */
function Item({ name, label, icon, on, onClick, ref }: ItemProps) {
  return (
    <button ref={ref} type="button" className="side-item" title={label ?? name} aria-label={label} aria-current={on ? "page" : undefined} onClick={onClick}>
      <i>{icon}</i>
      <span>{name}</span>
    </button>
  );
}

type SideProps = {
  /** The library's views, from the player's own list. */
  tabs: [Tab, string, LucideIcon][];
  /** The view on screen, or "settings" while Settings is open in its place. */
  at: Tab | "settings";
  onGo: (to: Tab) => void;
  onChat: () => void;
  onSettings: () => void;
  gear: Ref<HTMLButtonElement>;
  mood: MascotState;
  /** The chat shows a large mascot already, so the button gets a plain icon. */
  calm: boolean;
  /** Docs, Privacy and Terms. */
  links: ReactNode;
};

export function Sidebar({ tabs, at, onGo, onChat, onSettings, gear, mood, calm, links }: SideProps) {
  const {
    cfg: { puff, mas },
  } = useCfg();
  return (
    <header className="side-bar">
      <Link href="/" className="side-logo" aria-label="Jubeline home" title="Jubeline home">
        <Brand />
      </Link>
      <nav aria-label="Main">
        {tabs.map(([id, name, icon]) => (
          <Item key={id} name={name} icon={<Icn icon={icon} size={20} />} on={at === id} onClick={() => onGo(id)} />
        ))}
        {puff && (
          <Item
            name="Puff"
            label="Puff, chat"
            icon={
              mas.visible && !calm ? (
                <b style={{ width: mascotWidth(mas.size, true) + 8 }}>
                  <MascotArt state={mood} />
                </b>
              ) : (
                <Icn icon={MessageCircle} size={20} />
              )
            }
            on={at === "puff"}
            onClick={onChat}
          />
        )}
      </nav>
      <nav className="side-end" aria-label="Account and settings">
        <Item name="Account" icon={<Icn icon={UserRound} size={20} />} on={at === "account"} onClick={() => onGo("account")} />
        <Item ref={gear} name="Settings" icon={<Icn icon={Settings} size={20} />} on={at === "settings"} onClick={onSettings} />
        <div className="side-links">{links}</div>
      </nav>
    </header>
  );
}

/** How many songs show under the video. The Queue view has them all. */
const SOON = 8;

type SongProps = {
  /** The song's name with its buttons. */
  children: ReactNode;
  queue: Track[];
  cur: number;
  shuffle: boolean;
  ready: boolean;
  onStart: (index: number) => void;
  onQueue: () => void;
};

/** What plays now, under the video, and what follows it in the queue. */
export function NowPanel({ children, queue, cur, shuffle, ready, onStart, onQueue }: SongProps) {
  const from = cur + 1;
  const soon = queue.slice(from, from + SOON);
  return (
    <aside className="now-panel" aria-label="Now playing">
      {children}
      {soon.length > 0 && (
        <section className="soon" aria-labelledby="soon">
          <header>
            {/* With shuffle on, the next song is picked when this one ends. */}
            <h3 id="soon">{shuffle || cur < 0 ? "In the queue" : "Next in the queue"}</h3>
            <button type="button" className="link-btn" onClick={onQueue}>
              Open queue
            </button>
          </header>
          <ul>
            {soon.map((t, i) => (
              <li key={`${t.id}-${from + i}`}>
                <button type="button" disabled={!ready} aria-label={`Start ${t.title}`} title={t.title} onClick={() => onStart(from + i)}>
                  <img src={t.thumb} alt="" width={48} height={36} loading="lazy" />
                  <span>
                    <strong>{t.title}</strong>
                    <small>{t.channel}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

type BarProps = {
  track?: Track;
  transport: ReactNode;
  seek: ReactNode;
  level: ReactNode;
  /** The button for the pop-out mini player, where the browser has one. */
  mini: ReactNode;
};

/** The player bar along the bottom of the page. */
export function PlayBar({ track, transport, seek, level, mini }: BarProps) {
  return (
    <section className="play-bar" aria-label="Player controls">
      <div className="play-song">
        {track ? <img src={track.thumb} alt="" width={56} height={56} /> : <img src="/mascots/chill.webp" alt="" width={56} height={56} data-none="" />}
        <span>
          <strong title={track?.title}>{track?.title ?? "Nothing playing"}</strong>
          <small>{track?.channel ?? "Pick a song to start"}</small>
        </span>
      </div>
      <div className="play-mid">
        {transport}
        {seek}
      </div>
      <div className="play-end">
        {level}
        {mini}
      </div>
    </section>
  );
}
