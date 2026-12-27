import { Check, Plus } from "lucide-react";
import { Icn } from "@/shared/ui";

type Props = { artist: string; on: boolean; busy: boolean; onToggle: () => void };

/** Follow, beside the artist's name under the video. */
export default function FollowButton({ artist, on, busy, onToggle }: Props) {
  return (
    <button
      type="button"
      className="follow"
      data-on={on || undefined}
      aria-busy={busy || undefined}
      aria-label={on ? `Following ${artist}. Press to stop.` : `Follow ${artist}`}
      title={on ? `Stop following ${artist}` : `Follow ${artist} in Jubeline`}
      onClick={() => !busy && onToggle()}
    >
      <Icn icon={on ? Check : Plus} size={13} />
      <span>{on ? "Following" : "Follow"}</span>
    </button>
  );
}
