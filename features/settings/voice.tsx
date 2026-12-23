import { useCallback, useId, useState, useSyncExternalStore } from "react";
import { stopSpeaking, tryVoice } from "@/features/puff/local";
import { NATURAL, isNatural, naturalVoice, rankVoices } from "@/features/puff/voices";
import { live } from "@/shared/lib/live";
import { api } from "@/shared/lib/site";
import { Btn } from "@/shared/ui";
import { Choice } from "./field";
import { useCfg } from "./provider";

/** Whether the site offers natural voices to everyone. Asked when this setting first shows. */
const offered = live(async () => {
  try {
    const res = await api("/api/puff/speak", { signal: AbortSignal.timeout(8000) });
    return res.ok && ((await res.json()) as { on?: unknown }).on === true;
  } catch {
    return false;
  }
});

/** What to say after a sample, when it did not go as chosen. */
function note(heard: Awaited<ReturnType<typeof tryVoice>>, natural: boolean) {
  if (heard === "device" && natural) return "The natural voice isn’t available right now, so you heard your device’s voice.";
  if (heard !== "none") return "";
  return natural
    ? "The natural voice isn’t available right now, and this device has no voice to use instead."
    : "This voice isn’t on this device. Choose another one.";
}

/**
 * Puff's voice: off, a natural one, or one of the device's, with a sample to listen to.
 *
 * @param voices - the device's voices, each `voiceURI` once
 * @param ownKey - whether this device has a personal Gemini key, which brings the natural voices on any site
 */
export function Voice({ voices, ownKey }: { voices: SpeechSynthesisVoice[]; ownKey: boolean }) {
  const { cfg, setCfg } = useCfg();
  const site = useSyncExternalStore(offered.subscribe, offered.get, () => undefined);
  const [msg, setMsg] = useState("");
  const hint = useId();
  const quietOnLeave = useCallback(() => stopSpeaking, []);

  const value = cfg.puff ? cfg.voice : "";
  const natural = isNatural(value);
  const naturals = site || ownKey ? NATURAL : [];
  const known = [...naturals.map((v) => v.id as string), ...voices.map((v) => v.voiceURI)].includes(value);
  // The saved choice stays on show when it can't be used here: it may work on another device or later.
  const missing = naturalVoice(value) ? `${naturalVoice(value)?.name} (natural)` : "Unavailable voice";

  const about =
    cfg.puff && cfg.tts
      ? "Your speech URL below is used instead of this voice."
      : natural && !naturals.length && site === false
        ? "This voice isn’t available right now, so your device’s voice is used."
        : natural
          ? "Google gets the text of each reply to read it aloud. If that fails, your device’s voice is used."
          : "";

  async function sample() {
    setMsg("Playing a sample…");
    try {
      const heard = await tryVoice(cfg);
      if (heard !== "stopped") setMsg(note(heard, natural));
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
          ...(value && !known ? [{ id: value, name: missing, disabled: true }] : []),
          ...naturals.map((v) => ({ id: v.id as string, name: `${v.name} (natural)` })),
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
    </div>
  );
}
