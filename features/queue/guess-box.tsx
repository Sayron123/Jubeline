import { useMemo, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { History, UserRound, X } from "lucide-react";
import type { Follow } from "@/shared/lib/types";
import { Icn } from "@/shared/ui";
import { guess } from "./guess";
import type { Library } from "./mine";
import { clearPast, dropPast, rawPast, readPast, watchPast } from "./past";

const none = () => null;
const fieldOf = (box: Element | null) => box?.querySelector<HTMLInputElement>("input[type=search]");

type Props = Library & {
  follows: Follow[];
  /** The account whose past searches these are. Missing for a guest. */
  id?: string;
  typed: string;
  /** Hides the predictions: a search runs, or the results are for this text. */
  quiet: boolean;
  /** Searches for a prediction. */
  pick: (text: string) => void;
  /** The search form. */
  children: ReactNode;
};

/**
 * Predictions under the search field, from the first press in it. They push the page down instead of covering it, as
 * nothing may lie over the video, and they stay when the field loses focus: rows that move up would miss a press.
 */
export function GuessBox({ follows, likes, playlists, history, id, typed, quiet, pick, children }: Props) {
  const [open, setOpen] = useState(false);
  const raw = useSyncExternalStore(watchPast, () => rawPast(id), none);
  const past = useMemo(() => readPast(raw), [raw]);
  const shown = open && !quiet;
  const list = useMemo(
    () => (shown ? guess(typed, past, { likes, playlists, history }, follows) : []),
    [shown, typed, past, likes, playlists, history, follows],
  );

  /** The pressed row goes away, so the keyboard goes back to the field. After a tap that would open a phone's keyboard. */
  const leave = (ev: MouseEvent) => {
    const field = fieldOf(ev.currentTarget.closest(".guess-box"));
    if (ev.detail === 0) field?.focus();
    else field?.blur();
  };

  /** Up and Down go through the field and the rows. */
  const step = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.nativeEvent.isComposing) return;
    const field = fieldOf(ev.currentTarget);
    const rows = [...ev.currentTarget.querySelectorAll<HTMLElement>(".guess")];
    const el = ev.target as Node;
    const at = el === field ? -1 : rows.findIndex((row) => row.parentElement!.contains(el));
    if (at < 0 && el !== field) return;
    let to: HTMLElement | null | undefined;
    if (ev.key === "ArrowDown") to = rows[at + 1] ?? rows[at];
    else if (at >= 0 && ev.key === "ArrowUp") to = rows[at - 1] ?? field;
    else if (at >= 0 && ev.key === "Escape") to = field;
    if (!to) return;
    ev.preventDefault();
    to.focus();
  };

  return (
    <div
      className="guess-box"
      onKeyDown={step}
      onFocus={(ev) => {
        if ((ev.target as Element).matches("input[type=search]")) setOpen(true);
      }}
    >
      {children}
      {list.length > 0 && (
        <div className="guesses">
          {!typed.trim() && (
            <div className="guess-head">
              <h3>Your last searches</h3>
              <button
                type="button"
                className="btn"
                aria-label="Clear your past searches"
                onClick={(ev) => {
                  leave(ev);
                  clearPast(id);
                }}
              >
                Clear
              </button>
            </div>
          )}
          <ul aria-label={typed.trim() ? "Predictions" : "Your last searches"}>
            {list.map(({ text, kind }) => (
              <li key={kind + text}>
                <button
                  type="button"
                  className="guess"
                  onClick={(ev) => {
                    leave(ev);
                    pick(text);
                  }}
                >
                  <Icn icon={kind === "past" ? History : UserRound} size={16} />
                  <span title={text}>{text}</span>
                  {kind === "artist" && <small>Artist</small>}
                </button>
                {kind === "past" && (
                  <button
                    type="button"
                    className="tool"
                    aria-label={`Remove “${text}” from your past searches`}
                    onClick={(ev) => {
                      if (ev.detail === 0) leave(ev);
                      dropPast(text, id);
                    }}
                  >
                    <Icn icon={X} size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="sr-only" role="status">
        {shown && typed.trim() && list.length > 0 && `${list.length} ${list.length === 1 ? "prediction" : "predictions"}. Press Down to choose.`}
      </p>
    </div>
  );
}
