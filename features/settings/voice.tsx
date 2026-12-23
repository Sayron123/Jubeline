import { useCallback, useId, useState, useSyncExternalStore } from "react";
import { stopSpeaking, tryVoice } from "@/features/puff/local";
import { NATURAL, isNatural, naturalVoice, rankVoices } from "@/features/puff/voices";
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

  const value = cfg.puff ? cfg.voice : "";
  const natural = isNatural(value);
  const naturals = site || ownGeminiKey ? NATURAL : [];
  const known = [...naturals.map((v) => v.id as string), ...voices.map((v) => v.voiceURI)].includes(value);
  const unlistedName = naturalVoice(value) ? `${naturalVoice(value)?.label} (natural)` : "Unavailable voice";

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
