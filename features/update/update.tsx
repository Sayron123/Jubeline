import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import Modal from "@/features/plist/modal";
import { Btn, Icn } from "@/shared/ui";
import { mayAsk } from "./ask";
import { updates } from "./native";
import { describe, type State, type Updater } from "./updater";

const still = () => () => {};
const nothing = () => null;
const no = () => false;
/** The update's state, or null where the app can't update itself, on the server and while the website hydrates. */
const useUpdate = () => useSyncExternalStore(updates?.subscribe ?? still, updates?.get ?? nothing, nothing);

function Progress({ state }: { state: State }) {
  if (state.step !== "loading") return null;
  return <progress max={100} value={state.percent} aria-label="Update progress" />;
}

function Action({ state, store, solid }: { state: State; store: Updater; solid?: boolean }) {
  const { button } = describe(state);
  if (!button) return null;
  const [name, run] = button;
  return (
    <Btn className={solid ? "solid" : ""} onClick={() => void store[run]()}>
      {name}
    </Btn>
  );
}

/** What is new in the version on offer. Nothing for a release without a list. */
function News({ state: { notes, next } }: { state: State }) {
  if (!notes.length) return null;
  return (
    <ul className="update-news" aria-label={`What’s new in ${next}`}>
      {notes.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  );
}

/** The same list behind a press, where there is little room. */
function MoreNews({ state }: { state: State }) {
  if (!state.notes.length) return null;
  return (
    <details>
      <summary>What’s new</summary>
      <News state={state} />
    </details>
  );
}

/** Settings > General in the desktop and Android apps. */
export function Updates() {
  const state = useUpdate();
  if (!state || !updates) return null;
  return (
    <>
      <h3>App version</h3>
      <div className="pref-note">
        <div>
          Jubeline {state.current}
          <small role="status">{describe(state).text}</small>
        </div>
        <Action state={state} store={updates} />
      </div>
      <MoreNews state={state} />
      <Progress state={state} />
    </>
  );
}

// What could be in the pop-up's way is read from the page, so the player needs to pass nothing down.
let videoSeen = false;
function watchPage(tell: () => void) {
  const watch = new MutationObserver(tell);
  watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open", "class"] });
  return () => watch.disconnect();
}
function readPage() {
  const has = (selector: string) => !!document.querySelector(selector);
  // .screen is where the player draws the video. It is there before YouTube's frame is.
  videoSeen ||= has(".screen, iframe");
  return mayAsk({
    video: videoSeen,
    intro: has("#intro"),
    popup: has("dialog[open]:not(:has(.update-ask)), .prefs-scrim, .ask-pc"),
    mini: has(".widget.compact"),
    voice: has(".talk-status, .chat-btn.rec"),
  });
}

/** The question in the middle of the screen. During a download nothing closes it. */
function Ask({ state, store }: { state: State; store: Updater }) {
  const ready = state.step === "ready";
  const loading = state.step === "loading";
  return createPortal(
    <Modal title="Update Jubeline?" onClose={store.close} locked={loading}>
      <div className="update-ask">
        <p>
          New version <b>{state.next}</b>
          {state.current && <small>You have {state.current}</small>}
        </p>
        {state.notes.length > 0 && <h4>What’s new</h4>}
        <News state={state} />
        <p role="status">{ready ? "The music stops and the app closes while it updates." : describe(state).text}</p>
        <Progress state={state} />
        {!loading && (
          <div className="update-choices">
            {ready ? (
              <Btn className="solid" onClick={() => void store.install()}>
                Update now
              </Btn>
            ) : (
              <Action state={state} store={store} solid />
            )}
            <Btn onClick={store.close}>Not now</Btn>
          </div>
        )}
      </div>
    </Modal>,
    document.body,
  );
}

/**
 * Asks about a newer version: a pop-up when nothing is in its way (ask.ts), else a quiet note in the player with
 * the same two choices. Settings keeps the button whatever the answer was.
 */
export function UpdateNote() {
  const state = useUpdate();
  const clear = useSyncExternalStore(updates ? watchPage : still, updates ? readPage : no, no);
  if (!state?.next || !updates || state.closed === state.next) return null;
  if (clear) return <Ask state={state} store={updates} />;
  return (
    <div className="update-note">
      <p role="status">{describe(state).text}</p>
      <Action state={state} store={updates} />
      {state.step !== "loading" && (
        <Btn aria-label="Not now" title="Not now" onClick={updates.close}>
          <Icn icon={X} size={14} />
        </Btn>
      )}
      <MoreNews state={state} />
      <Progress state={state} />
    </div>
  );
}
