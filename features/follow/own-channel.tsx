import { Plus } from "lucide-react";
import Modal from "@/features/plist/modal";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import Credit from "@/shared/ui/credit";
import type { Seek } from "./use-own";

type Props = { seek: Seek; onFollow: (song: Track) => void; onSearch: () => void; onClose: () => void };

/** The channels that can be the artist's own, each with Follow. */
export default function OwnChannel({ seek: { artist, found, problem }, onFollow, onSearch, onClose }: Props) {
  return (
    <Modal title={`Follow ${artist}`} onClose={onClose}>
      <p className="hint">
        YouTube made this song’s channel by itself, and it never shows what is new. {found?.length ? "Pick the artist’s own channel:" : ""}
      </p>
      {!found ? (
        <p className="hint" role="status">
          Looking for {artist}’s own channel…
        </p>
      ) : (
        <>
          {found.length > 0 && (
            <ul className="own-channels">
              {found.map((t) => (
                <li key={t.channelId}>
                  <span>
                    <strong>{t.channel}</strong>
                    <small>{t.title}</small>
                  </span>
                  <Btn aria-label={`Follow ${t.channel}`} onClick={() => onFollow(t)}>
                    <Icn icon={Plus} size={15} /> Follow
                  </Btn>
                </li>
              ))}
            </ul>
          )}
          {problem ? (
            <p className="hint" role="status">
              {problem}
            </p>
          ) : (
            !found.length && (
              <p className="hint" role="status">
                We couldn’t find {artist}’s own channel. You can look for it in Search: start one of its songs and press Follow there.
              </p>
            )
          )}
          {!found.length && !problem && (
            <Btn className="solid" onClick={onSearch}>
              Search
            </Btn>
          )}
          {found.length > 0 && <Credit />}
        </>
      )}
    </Modal>
  );
}
