import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Btn, Icn } from "@/shared/ui";
import { updates } from "./native";
import { describe, type State, type Updater } from "./updater";

const still = () => () => {};
const nothing = () => null;
/** The update's state, or null where the app can't update itself, on the server and while the website hydrates. */
const useUpdate = () => useSyncExternalStore(updates?.subscribe ?? still, updates?.get ?? nothing, nothing);

function Progress({ state }: { state: State }) {
  if (state.step !== "loading") return null;
  return <progress max={100} value={state.percent} aria-label="Update progress" />;
}

function Action({ state, store }: { state: State; store: Updater }) {
  const { button } = describe(state);
  if (!button) return null;
  const [name, run] = button;
  return <Btn onClick={() => void store[run]()}>{name}</Btn>;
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
      <Progress state={state} />
    </>
  );
}

/** The player's quiet note about a newer version. Closing it hides that version for good; Settings still has it. */
export function UpdateNote() {
  const state = useUpdate();
  if (!state?.next || !updates || state.closed === state.next) return null;
  return (
    <div className="update-note">
      <p role="status">{describe(state).text}</p>
      <Action state={state} store={updates} />
      {state.step !== "loading" && (
        <Btn aria-label="Not now" title="Not now" onClick={updates.close}>
          <Icn icon={X} size={14} />
        </Btn>
      )}
      <Progress state={state} />
    </div>
  );
}
