import Link from "next/link";
import {
  ArrowUpRight,
  Download,
  ListMusic,
  Mic,
  MonitorPlay,
  Palette,
  PictureInPicture2,
  Plus,
  Smartphone,
} from "lucide-react";
import Choices from "./choices";
import { SiteLinks } from "./links";
import Preview from "./preview";
import Cover from "./cover";
import { Feel } from "./feel";

const features = [
  {
    icon: MonitorPlay,
    title: "Compact player",
    slug: "player",
    text: "Keep YouTube and the controls together, in your browser or in one resizable window.",
  },
  {
    icon: ListMusic,
    title: "Playlists",
    slug: "player",
    text: "Paste a playlist link, rearrange the queue and save your own mix.",
  },
  {
    icon: Mic,
    title: "Puff voice and chat",
    slug: "puff",
    text: "Ask Puff to queue a song or turn the volume down. Speak or type.",
  },
  {
    icon: Smartphone,
    title: "Phone remote",
    slug: "remote",
    text: "Pick the next song from the couch. The music stays on your computer.",
  },
  {
    icon: PictureInPicture2,
    title: "Mini player",
    slug: "player",
    text: "Pop out a small set of controls on supported desktop browsers.",
  },
  {
    icon: Palette,
    title: "Mascots and themes",
    slug: "settings",
    text: "Choose a companion, tune the glass or bring your own Rive character.",
  },
];

const faq = [
  [
    "Do I need an account?",
    "You can play as a guest. Sign in to sync your library and settings or control the player from your phone.",
  ],
  [
    "Can I use Jubeline without AI?",
    "Yes. Switch off AI replies in Settings. You can still type simple commands like “next” or “volume 40”.",
  ],
  [
    "Can I listen offline?",
    "Jubeline streams videos through YouTube. Playback needs an internet connection, even with the app installed.",
  ],
  [
    "What if I reach a daily limit?",
    "If search runs out, paste a YouTube link or play songs from your library. Limits reset at midnight Pacific time. For Puff, you can add your own AI key in Settings.",
  ],
];

export default function Home() {
  return (
    <>
      <section className="site-intro">
        <h1>
          Your music, <span>close at hand.</span>
        </h1>
        <p>A compact YouTube player with playlists, voice control and a phone remote.</p>
      </section>
      <div className="site-showcase">
        <Preview>
          <Cover />
        </Preview>
        <Choices />
      </div>
      <section className="site-section" id="features">
        <h2>Features</h2>
        <Feel className="site-grid">
          {features.map(({ icon: Icon, title, text, slug }, i) => (
            <Link key={title} className="site-feature glass" data-glow href={"/docs/" + slug}>
              <div>
                <Icon size={24} />
                <span>0{i + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </Link>
          ))}
        </Feel>
      </section>
      <section className="site-section site-steps">
        <h2>How it works</h2>
        <ol>
          <li>
            <Link href="/player">Open the player</Link> here or install the app.
          </li>
          <li>Search for a song or paste a YouTube link.</li>
          <li>Press play. Ask Puff for the next track.</li>
        </ol>
      </section>
      <section className="site-section site-faq">
        <div>
          <h2>FAQ</h2>
          <Link href="/docs/faq">
            More answers <ArrowUpRight size={18} />
          </Link>
        </div>
        <div>
          {faq.map(([title, text]) => (
            <details key={title}>
              <summary>
                {title}
                <Plus size={20} />
              </summary>
              <p>{text}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="site-section site-cta glass">
        <h2>Take Jubeline with you.</h2>
        <Link className="site-btn hot" href="/download">
          <Download size={18} />
          Download
        </Link>
      </section>
      <section className="site-info glass">
        <h2>Other stuff you need to know</h2>
        <SiteLinks contact />
      </section>
    </>
  );
}
