import { useCallback, useState } from "react";
import { Btn, Slider, Sw } from "@/shared/ui";
import { desktop } from "@/features/dev/bridge";
import { Updates } from "@/features/update/update";
import { useCfg } from "./provider";
import { defaults } from "./cfg";
import { Choice, Field } from "./field";
import { Searches } from "./searches";

const langs = [
  "ar",
  "bn",
  "de",
  "en",
  "es",
  "fil",
  "fr",
  "hi",
  "id",
  "it",
  "ja",
  "ko",
  "ms",
  "nl",
  "pl",
  "pt",
  "ru",
  "ta",
  "th",
  "tr",
  "uk",
  "vi",
  "zh-CN",
  "zh-TW",
];
const names = new Intl.DisplayNames(["en"], { type: "language" });

export default function General() {
  const { cfg, setCfg, pinErr } = useCfg();
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const scan = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setMics(list.filter((dev) => dev.kind === "audioinput" && dev.deviceId && dev.deviceId !== "default"));
    } catch {
      setMsg("Microphone selection needs a secure connection and browser support.");
    }
  }, []);

  /** Keeps the list current while this tab is on screen. */
  const watch = useCallback(() => {
    void scan();
    navigator.mediaDevices?.addEventListener("devicechange", scan);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", scan);
  }, [scan]);

  async function grant() {
    setBusy(true);
    setMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      await scan();
    } catch {
      setMsg("Allow microphone access in your browser or system settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Searches />
      <h3 ref={watch}>Voice input</h3>
      <Choice
        name="Microphone"
        value={cfg.mic}
        onChange={(mic) => setCfg({ mic })}
        options={[
          { id: "", name: "System default" },
          ...(cfg.mic && !mics.some((dev) => dev.deviceId === cfg.mic)
            ? [{ id: cfg.mic, name: "Unavailable microphone", disabled: true }]
            : []),
          ...mics.map((dev, i) => ({ id: dev.deviceId, name: dev.label || "Microphone " + (i + 1) })),
        ]}
      />
      {(!mics.length || mics.some((dev) => !dev.label)) && (
        <div className="pref-note">
          <small>Grant microphone access to see input names. This check sends no audio.</small>
          <Btn disabled={busy} onClick={grant}>
            {busy ? "Checking…" : "Show microphones"}
          </Btn>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
      <Field
        name="Mic sensitivity"
        hint={cfg.sens === defaults.sens ? "Standard" : cfg.sens < defaults.sens ? "Lower" : "Higher"}
      >
        <Slider
          min={0}
          max={100}
          value={cfg.sens}
          aria-label="Mic sensitivity"
          onChange={(ev) => setCfg({ sens: Number(ev.target.value) })}
        />
      </Field>
      <div className="pref-note">
        <small>
          Higher picks up quiet voices. Lower ignores background noise. Standard works for most microphones.
        </small>
        <Btn disabled={cfg.sens === defaults.sens} onClick={() => setCfg({ sens: defaults.sens })}>
          Use standard
        </Btn>
      </div>
      <Choice
        name="Language"
        hint="Used by Puff"
        value={cfg.lang}
        onChange={(lang) => setCfg({ lang })}
        options={[{ id: "", name: "Auto-detect" }, ...langs.map((id) => ({ id, name: names.of(id) ?? id }))]}
      />
      {desktop() && (
        <>
          <h3>Window</h3>
          <Field name="Always on top">
            <Sw checked={cfg.top} onChange={(ev) => setCfg({ top: ev.target.checked })} />
          </Field>
          {pinErr && <p role="status">Couldn’t change the window position.</p>}
        </>
      )}
      <Updates />
    </>
  );
}
