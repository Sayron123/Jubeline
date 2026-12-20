import { useCallback, useEffect, useState } from "react";
import { Btn, Sel, Sw } from "@/shared/ui";
import { desktop } from "@/features/dev/bridge";
import { useCfg } from "./provider";
import { Field } from "./field";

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

  useEffect(() => {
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
      <h3>Voice input</h3>
      <Field name="Microphone">
        <Sel value={cfg.mic} onChange={(ev) => setCfg({ mic: ev.target.value })}>
          <option value="">System default</option>
          {cfg.mic && !mics.some((dev) => dev.deviceId === cfg.mic) && (
            <option disabled value={cfg.mic}>
              Unavailable microphone
            </option>
          )}
          {mics.map((dev, i) => (
            <option key={dev.deviceId} value={dev.deviceId}>
              {dev.label || "Microphone " + (i + 1)}
            </option>
          ))}
        </Sel>
      </Field>
      {(!mics.length || mics.some((dev) => !dev.label)) && (
        <div className="pref-note">
          <small>Grant microphone access to see input names. This check sends no audio.</small>
          <Btn disabled={busy} onClick={grant}>
            {busy ? "Checking…" : "Show microphones"}
          </Btn>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
      <Field name="Language" hint="Used by Puff">
        <Sel value={cfg.lang} onChange={(ev) => setCfg({ lang: ev.target.value })}>
          <option value="">Auto-detect</option>
          {langs.map((lang) => (
            <option key={lang} value={lang}>
              {names.of(lang)}
            </option>
          ))}
        </Sel>
      </Field>
      {desktop() && (
        <>
          <h3>Window</h3>
          <Field name="Always on top">
            <Sw checked={cfg.top} onChange={(ev) => setCfg({ top: ev.target.checked })} />
          </Field>
          {pinErr && <p role="status">Couldn’t change the window position.</p>}
        </>
      )}
    </>
  );
}
