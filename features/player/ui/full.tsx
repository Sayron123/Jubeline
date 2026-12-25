import type { ReactNode } from "react";
import { Maximize, Minimize, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import type { Track } from "@/shared/lib/types";
import { full } from "../hooks/full";
import Tool from "./tool";

const toggle = () => void full.toggle();

/** Turns full screen on. It is there only while there is a video, and where the browser can do it. */
export const FullButton = ({ video }: { video: boolean }) =>
  video && full.can() && <Tool name="Full screen" icon={Maximize} className="full-go" onClick={toggle} />;

type Props = {
  track?: Track;
  /** A message, such as a skipped song. It takes the channel's place, as the page's own messages are out of sight. */
  notice: string;
  playing: boolean;
  ready: boolean;
  /** The queue has songs. */
  songs: boolean;
  seek: ReactNode;
  onPrev: () => void;
  onToggle: () => void;
  onNext: () => void;
};

/**
 * The controls in full screen, under or beside the video but never on it (styles/full.css). While a song plays and
 * nobody touches anything they go away (../hooks/rest.ts), but not while there is something to say or to press.
 */
export function FullBar({ track, notice, playing, ready, songs, seek, onPrev, onToggle, onNext }: Props) {
  return (
    <div className="full-bar" role="group" aria-label="Player controls" tabIndex={-1} data-stay={!playing || !!notice || undefined}>
      <div className="full-song">
        <strong>{track?.title ?? "Nothing playing"}</strong>
        <small role="status">{notice || track?.channel}</small>
      </div>
      <div className="full-keys">
        <Tool name="Previous" icon={SkipBack} disabled={!track} onClick={onPrev} />
        <Tool name={playing ? "Pause" : "Start"} icon={playing ? Pause : Play} className="main-play" disabled={!ready || !songs} onClick={onToggle} />
        <Tool name="Next" icon={SkipForward} disabled={!songs} onClick={onNext} />
      </div>
      {seek}
      <Tool name="Exit full screen" icon={Minimize} className="full-exit" onClick={toggle} />
    </div>
  );
}
