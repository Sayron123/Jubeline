import { useCallback, useId, useState, useSyncExternalStore } from "react";
import { stopSpeaking, tryVoice } from "@/features/puff/local";
import { canRunKokoro, deleteKokoro, downloadKokoro, kokoro } from "@/features/puff/kokoro";
import {
  NATURAL,
  ON_DEVICE,
  isNatural,
  isOnDevice,
  naturalVoice,
  onDeviceSpeaks,
  onDeviceVoice,
  rankVoices,
} from "@/features/puff/voices";
import { live } from "@/shared/lib/live";
import { api } from "@/shared/lib/site";
import { Btn } from "@/shared/ui";
import { Choice } from "./field";
import { useCfg } from "./provider";

const offered = live(async () => {
  try {
    const res = await api("/api/puff/speak", { signal: AbortSignal.timeout(8000) });
    return res.ok && ((await res.json()) as { on?: unknown }).on === true;
  } catch {
    return false;
  }
});

const noChange = () => () => {};
const mb = (bytes: number) => Math.round(bytes / 1e6);
const languages = new Intl.DisplayNames(["en"], { type: "language" });

const PROBLEMS = {
  space: "There isn’t enough free space for the voices. Free some up and try again.",
  damaged: "The download came through damaged, so it was removed. Try again.",
  connection: "The download stopped. Check your connection and try again.",
};

/** The Download button, its progress and Delete. Nothing else starts a download. */
function Download() {
  const state = useSyncExternalStore(kokoro.subscribe, kokoro.get, () => undefined);
  if (!state) return null;
  if (state.step === "loading")
    return (
      <div className="pref-stack">
        <progress value={state.done} max={state.total} aria-label="Downloading the voices" />
        <div className="pref-actions">
          <Btn onClick={kokoro.cancel}>Cancel</Btn>
          <small>
            Downloading: {mb(state.done)} of {mb(state.total)} MB
          </small>
        </div>
      </div>
    );
  if (state.step === "ready")
    return (
      <div className="pref-actions">
        <Btn
          onClick={() => {
            stopSpeaking();
            void deleteKokoro();
          }}
        >
          Delete download
        </Btn>
        <small>Voices on this PC: {mb(kokoro.total)} MB</small>
      </div>
    );
  return (
    <div className="pref-stack">
      <small>Free natural voices that run on this PC, in English. They need a {mb(kokoro.total)} MB download.</small>
      <div className="pref-actions">
        <Btn onClick={() => void downloadKokoro()}>Download</Btn>
      </div>
      {state.problem && <small role="alert">{PROBLEMS[state.problem]}</small>}
    </div>
  );
}

function sampleMessage(heard: Awaited<ReturnType<typeof tryVoice>>, natural: boolean) {
  if (heard === "device" && natural) return "The natural voice isn’t available right now, so you heard your device’s voice.";
  if (heard !== "none") return "";
  return natural
    ? "The natural voice isn’t available right now, and this device has no voice to use instead."
    : "This voice isn’t on this device. Choose another one.";
}

export function Voice({ voices, ownGeminiKey }: { voices: SpeechSynthesisVoice[]; ownGeminiKey: boolean }) {
  const { cfg, setCfg } = useCfg();
  const site = useSyncExternalStore(offered.subscribe, offered.get, () => undefined);
  const [msg, setMsg] = useState("");
  const hint = useId();
  const quietOnLeave = useCallback(() => stopSpeaking, []);

  const pc = useSyncExternalStore(noChange, canRunKokoro, () => false);
  const files = useSyncExternalStore(kokoro.subscribe, kokoro.get, () => undefined);

  const value = cfg.puff ? cfg.voice : "";
  const onDevice = isOnDevice(value);
  const natural = isNatural(value) || onDevice;
  const naturals = site || ownGeminiKey ? NATURAL : [];
  const downloaded = pc && files?.step === "ready" ? ON_DEVICE : [];
  const known = [...[...naturals, ...downloaded].map((v) => v.id as string), ...voices.map((v) => v.voiceURI)].includes(value);
  const unlisted = onDeviceVoice(value)?.label ?? naturalVoice(value)?.label;
  const where = !onDevice ? "natural" : !pc || files?.step === "none" ? "not on this device" : "on this PC";
  const unlistedName = unlisted ? `${unlisted} (${where})` : "Unavailable voice";

  const about =
    cfg.puff && cfg.tts
      ? "Your speech URL below is used instead of this voice."
      : onDevice
        ? !pc
          ? "This voice only works on a PC, so your device’s voice is used."
          : files?.step === "none"
            ? "This voice isn’t downloaded on this PC, so your device’s voice is used."
            : !onDeviceSpeaks(cfg.lang)
              ? `This voice only speaks English, so your device’s voice reads replies in ${languages.of(cfg.lang)}.`
              : "Replies are read aloud on this PC, so nothing is sent anywhere for the voice."
        : natural && !naturals.length && site === false
          ? "This voice isn’t available right now, so your device’s voice is used."
          : natural
            ? "Google gets the text of each reply to read it aloud. If that fails, your device’s voice is used."
            : "";

  async function sample() {
    setMsg("Playing a sample…");
    try {
      const heard = await tryVoice(cfg);
      if (heard !== "stopped") setMsg(sampleMessage(heard, natural));
    } catch {
      setMsg("Your speech URL didn’t answer. Check it below.");
    }
  }

  return (
    <div className="pref-stack" ref={quietOnLeave}>
      <Choice
        name="Puff’s voice"
        hint="Reads replies aloud"
        value={value}
        onChange={(voice) => {
          stopSpeaking();
          setMsg("");
          setCfg({ voice });
        }}
        options={[
          { id: "", name: "Off" },
          ...(value && !known ? [{ id: value, name: unlistedName, disabled: true }] : []),
          ...naturals.map((v) => ({ id: v.id as string, name: `${v.label} (natural)` })),
          ...downloaded.map((v) => ({ id: v.id as string, name: `${v.label} (on this PC)` })),
          ...rankVoices(voices, cfg.lang || navigator.language).map((v) => ({
            id: v.voiceURI,
            name: `${v.name} · ${v.lang}`,
          })),
        ]}
      />
      {(value || (cfg.puff && cfg.tts)) && (
        <div className="pref-actions">
          <Btn onClick={sample} aria-label="Try it: Puff’s voice" aria-describedby={about ? hint : undefined}>
            Try it
          </Btn>
          <small role="status">{msg}</small>
        </div>
      )}
      {about && <small id={hint}>{about}</small>}
      {pc && <Download />}
    </div>
  );
}
