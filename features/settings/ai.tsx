import { useEffect, useState, type FormEvent } from "react";
import { Btn, Inp, Sel, Sw } from "@/shared/ui";
import { readKey, writeKey } from "@/features/auth/keys";
import { desktop } from "@/features/dev/bridge";
import { localOk, testModel } from "@/features/puff/local";
import type { Cfg } from "./cfg";
import { Field } from "./field";
import { useCfg } from "./provider";
import { safeUrl } from "./safe";

function ApiKey({ kind }: { kind: "gemini" | "youtube" }) {
  const [stored, setStored] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState("");
  const name = kind === "gemini" ? "Gemini" : "YouTube";

  useEffect(() => {
    readKey(kind)
      .then((key) => setStored(!!key))
      .catch(() => setMsg("Key storage is unavailable."))
      .finally(() => setBusy(false));
  }, [kind]);

  async function save(key: string) {
    if (key && !/^[-\w]{10,256}$/.test(key)) {
      setMsg("Enter 10 to 256 letters, numbers, underscores or hyphens.");
      return;
    }
    setBusy(true);
    try {
      await writeKey(kind, key);
      setStored(!!key);
      setValue("");
      setMsg(key ? "Saved on this device." : "Key removed.");
    } catch {
      setMsg("Couldn’t update this key. Check access to device storage.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        void save(value.trim());
      }}
    >
      <label className="pref-stack">
        {name} API key
        <Inp
          type="password"
          value={value}
          placeholder={stored ? "Saved · enter a replacement" : "Use shared limits"}
          autoComplete="off"
          spellCheck={false}
          required
          maxLength={256}
          onChange={(ev) => setValue(ev.target.value)}
        />
      </label>
      <div className="pref-actions">
        <Btn type="submit" disabled={busy || !value.trim()}>
          Save {name} key
        </Btn>
        {stored && (
          <Btn disabled={busy} onClick={() => save("")}>
            Remove {name} key
          </Btn>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </form>
  );
}

function Endpoint({ local = false }: { local?: boolean }) {
  const { cfg, setCfg } = useCfg();
  const [url, setUrl] = useState(local ? cfg.url : cfg.tts);
  const [model, setModel] = useState(cfg.model);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const link = url.trim();
    if ((local || link) && !safeUrl(link)) {
      setMsg("Use HTTPS or loopback HTTP. Omit credentials, query strings and fragments.");
      return;
    }
    if (local && !model.trim()) {
      setMsg("Enter a model name.");
      return;
    }
    const patch = local ? { url: link, model: model.trim() } : { tts: link };
    if ((ev.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "test") {
      setBusy(true);
      setMsg("Testing connection…");
      try {
        setMsg(await testModel({ ...cfg, ...patch }));
      } catch {
        setMsg("Couldn’t connect. Check the server address, model and CORS settings.");
      } finally {
        setBusy(false);
      }
      return;
    }
    setCfg(patch);
    setMsg(link ? "Saved on this device." : "Using your system voice selection.");
  }

  return (
    <form onSubmit={submit}>
      <label className="pref-stack">
        {local ? "OpenAI-compatible server" : "Custom text-to-speech URL"}
        <Inp
          type="url"
          autoComplete="off"
          maxLength={512}
          required={local}
          value={url}
          placeholder="https://"
          onChange={(ev) => {
            setUrl(ev.target.value);
            setMsg("");
          }}
        />
      </label>
      {local && (
        <label className="pref-stack">
          Model
          <Inp
            value={model}
            required
            maxLength={128}
            onChange={(ev) => {
              setModel(ev.target.value);
              setMsg("");
            }}
          />
        </label>
      )}
      <small>
        {local
          ? "Puff sends text here and turns off voice input. Testing sends “Reply with OK” to this server."
          : "Puff sends text and language as JSON and receives audio. Leave blank to use your voice selection."}
      </small>
      <div className="pref-actions">
        <Btn type="submit" disabled={busy}>
          Save {local ? "model" : "speech URL"}
        </Btn>
        {local && (
          <Btn type="submit" value="test" disabled={busy}>
            Test connection
          </Btn>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </form>
  );
}

export default function Ai() {
  const { cfg, setCfg } = useCfg();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const list = () => setVoices(speech.getVoices());
    list();
    speech.addEventListener("voiceschanged", list);
    return () => speech.removeEventListener("voiceschanged", list);
  }, []);

  return (
    <>
      <h3>Puff</h3>
      <Field name="Tone">
        <Sel value={cfg.tone} onChange={(ev) => setCfg({ tone: ev.target.value as Cfg["tone"] })}>
          <option value="friendly">Friendly</option>
          <option value="short">Short</option>
          <option value="playful">Playful</option>
          <option value="plain">Plain</option>
        </Sel>
      </Field>
      <Field name="System voice">
        <Sel value={cfg.voice} onChange={(ev) => setCfg({ voice: ev.target.value })}>
          <option value="">Off</option>
          {cfg.voice && !voices.some((voice) => voice.voiceURI === cfg.voice) && (
            <option disabled value={cfg.voice}>
              Unavailable voice
            </option>
          )}
          {voices.map((voice, i) => (
            <option key={voice.voiceURI + i} value={voice.voiceURI}>
              {voice.name} · {voice.lang}
            </option>
          ))}
        </Sel>
      </Field>
      <Endpoint />
      <h3>Personal API keys</h3>
      <small>
        Personal keys require HTTPS and use your provider quotas. They bypass shared limits and stay in{" "}
        {desktop() ? "the operating system’s secure store" : "this browser’s local storage"}. Remove them before sharing
        this device.
      </small>
      <ApiKey kind="gemini" />
      <ApiKey kind="youtube" />
      {localOk() && (
        <>
          <h3>Local model</h3>
          <Field name="Use local model">
            <Sw checked={cfg.local} onChange={(ev) => setCfg({ local: ev.target.checked })} />
          </Field>
          <Endpoint local />
        </>
      )}
    </>
  );
}
