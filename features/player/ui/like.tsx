import { useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";
import Tool from "./tool";

/** A little longer than the longest movement in styles/like.css. */
const DONE = 600;

/**
 * The song's Like button. Only a press sets `data-pop`, which styles/like.css animates, so a song that is already liked
 * shows up without a movement. It is taken off again, or a button that was hidden for a while would repeat it.
 */
export default function LikeButton({ liked, onToggle }: { liked: boolean; onToggle: () => void }) {
  const [pop, setPop] = useState<"like" | "unlike">();
  const timer = useRef(0);
  function press() {
    setPop(liked ? "unlike" : "like");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPop(undefined), DONE);
    onToggle();
  }
  return <Tool name={liked ? "Unlike" : "Like"} icon={ThumbsUp} className="like" aria-pressed={liked} data-pop={pop} onClick={press} />;
}
