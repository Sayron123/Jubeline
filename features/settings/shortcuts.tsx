import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Btn, Sel } from "@/shared/ui";
import { desktop } from "@/features/dev/bridge";
import { defaults } from "./cfg";
import { useCfg } from "./provider";
import { actions, choices, conflict, label, names, type Action } from "./safe";

export default function Shortcuts() {
  const { cfg, setCfg } = useCfg();
  const [msg, setMsg] = useState("");

  function change(act: Action, key: string) {
    const other = conflict(cfg.keys, act, key);
    if (other) {
      setMsg(label(key) + " is assigned to " + names[other] + ". Change that shortcut first.");
      return;
    }
    setCfg({ keys: { ...cfg.keys, [act]: key } });
    setMsg("");
  }

  return (
    <>
      <div className="pref-note">
        <small>
          Shortcuts work when the player has focus.{desktop() && " Media keys also work in the background."}
        </small>
        <Btn
          onClick={() => {
            setCfg({ keys: defaults.keys });
            setMsg("Default keys restored.");
          }}
        >
          <RotateCcw size={15} /> Reset
        </Btn>
      </div>
      {msg && <p role="status">{msg}</p>}
      <table>
        <thead>
          <tr>
            <th>Action</th>
            <th>Key</th>
          </tr>
        </thead>
        <tbody>
          {actions.map((act) => (
            <tr key={act}>
              <td>{names[act]}</td>
              <td>
                <Sel aria-label={names[act]} value={cfg.keys[act]} onChange={(ev) => change(act, ev.target.value)}>
                  {choices.map((key) => (
                    <option key={key} value={key}>
                      {label(key)}
                    </option>
                  ))}
                </Sel>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
