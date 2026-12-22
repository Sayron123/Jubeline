import { Fragment, useRef, useState, type KeyboardEvent } from "react";
import { RotateCcw } from "lucide-react";
import { Btn } from "@/shared/ui";
import { desktop } from "@/features/dev/bridge";
import { defaults } from "./cfg";
import { useCfg } from "./provider";
import { actions, assign, conflict, label, names, readPress, type Action } from "./safe";

/** A message under one row. `key` is set when that key is taken and can be swapped. */
type Note = { act: Action; text: string; key?: string };

/** Brings a new message into the scrolling pane. */
function reveal(el: HTMLDivElement) {
  el.scrollIntoView({ block: "nearest" });
  return () => {};
}

export default function Shortcuts() {
  const { cfg, setCfg } = useCfg();
  const [rec, setRec] = useState<Action | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [msg, setMsg] = useState("");
  const field = useRef<HTMLButtonElement>(null);

  function record(act: Action, el: HTMLButtonElement) {
    el.focus(); // Safari does not focus a clicked button, and recording stops on blur
    field.current = el;
    setRec(act);
    setNote(null);
    setMsg("");
  }

  function press(act: Action, ev: KeyboardEvent<HTMLButtonElement>) {
    if (rec !== act) {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      ev.preventDefault();
      if (!ev.repeat) record(act, ev.currentTarget);
      return;
    }
    const hit = readPress(ev.nativeEvent);
    if (hit.do === "leave") return;
    ev.preventDefault(); // also tells Settings not to close on Escape
    if (hit.do === "wait") return;
    if (hit.do === "refuse") return setNote({ act, text: hit.why });
    setRec(null);
    setNote(null);
    if (hit.do !== "set" || hit.key === cfg.keys[act]) return;
    const other = conflict(cfg.keys, act, hit.key);
    if (other)
      return setNote({
        act,
        key: hit.key,
        text: `${label(hit.key)} is already used for ${names[other]}. If you use it here, ${names[other]} gets ${label(cfg.keys[act])}.`,
      });
    setCfg({ keys: assign(cfg.keys, act, hit.key) });
    setMsg(`${names[act]} is now ${label(hit.key)}.`);
  }

  function answer(act: Action, key?: string) {
    if (key) {
      setCfg({ keys: assign(cfg.keys, act, key) });
      setMsg(`${names[act]} is now ${label(key)}.`);
    }
    setNote(null);
    field.current?.focus();
  }

  return (
    <>
      <div className="pref-note">
        <small role="status">
          {msg || (
            <>
              Select a key, then press the new one. Shortcuts work when the player has focus.
              {desktop() && " Media keys also work in the background."}
            </>
          )}
        </small>
        <Btn
          onClick={() => {
            setCfg({ keys: defaults.keys });
            setNote(null);
            setMsg("Default keys restored.");
          }}
        >
          <RotateCcw size={15} /> Reset to defaults
        </Btn>
      </div>
      <table className="pref-keys">
        <thead>
          <tr>
            <th>Action</th>
            <th>Key</th>
          </tr>
        </thead>
        <tbody>
          {actions.map((act) => (
            <Fragment key={act}>
              <tr>
                <td>{names[act]}</td>
                <td>
                  <button
                    type="button"
                    className="inp pref-key"
                    data-recording={rec === act ? "" : undefined}
                    aria-label={rec === act ? `Press a key for ${names[act]}. Escape cancels.` : `${names[act]}: ${label(cfg.keys[act])}`}
                    onClick={(ev) => (rec === act ? setRec(null) : record(act, ev.currentTarget))}
                    onKeyDown={(ev) => press(act, ev)}
                    onKeyUp={(ev) => {
                      if (ev.key === " ") ev.preventDefault(); // Firefox would click on release and record again
                    }}
                    onBlur={() => {
                      if (rec !== act) return;
                      setRec(null);
                      setNote(null);
                    }}
                  >
                    {rec === act ? "Press a key" : label(cfg.keys[act])}
                  </button>
                </td>
              </tr>
              {note?.act === act && (
                <tr>
                  <td colSpan={2}>
                    <div key={note.text} ref={reveal} role="alert" className="pref-warn">
                      <span>{note.text}</span>
                      {note.key && (
                        <div className="pref-actions">
                          <Btn onClick={() => answer(act, note.key)}>Swap keys</Btn>
                          <Btn onClick={() => answer(act)}>Keep {label(cfg.keys[act])}</Btn>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  );
}
