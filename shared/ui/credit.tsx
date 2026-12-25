import { useCfg } from "@/features/settings/provider";
import "./credit.css";

/**
 * Says that the songs, names and pictures on a page come from YouTube, as its API rules ask (Developer Policies
 * III.F.2.a). The files in public/youtube are YouTube's own and must stay as they are, and the logo must link to
 * YouTube: https://developers.google.com/youtube/terms/branding-guidelines
 */
export default function Credit() {
  const { light } = useCfg();
  return (
    <a className="yt-credit" href="https://www.youtube.com/" target="_blank" rel="noopener" data-ext="">
      {/* YouTube names its files after the logo's color, so the dark one is for a light page. */}
      <img src={`/youtube/developed-with-youtube-sentence-case-${light ? "dark" : "light"}.png`} alt="Developed with YouTube" width={230} height={82} />
    </a>
  );
}
