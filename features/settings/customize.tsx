import { useEffect, useState } from "react";
import { Btn, Inp, Sel, Seg, Slider, Sw } from "@/shared/ui";
import { MascotArt } from "@/features/mas/mas";
import { MOVES } from "@/features/mas/sprite";
import { ACCESSORIES, COLORS, clearUpload, loadManifest, loadUpload, saveUpload } from "@/features/mas/prefs";
import type { Cfg } from "./cfg";
import { useCfg } from "./provider";
import { Field } from "./field";

function Colors({
  name,
  list,
  value,
  onPick,
}: {
  name: string;
  list: readonly string[];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <div className="pref-stack" role="group" aria-label={name}>
      {name}
      <div className="pref-actions">
        {list.map((color) => (
          <button
            key={color}
            type="button"
            style={{ backgroundColor: color }}
            className="pref-swatch"
            aria-label={color}
            aria-pressed={value === color}
            onClick={() => onPick(color)}
          />
        ))}
        <Inp type="color" aria-label={"Custom " + name} value={value} onChange={(ev) => onPick(ev.target.value)} />
      </div>
    </div>
  );
}

function Mascot() {
  const { cfg, setCfg } = useCfg();
  const mas = cfg.mas;
  const [skins, setSkins] = useState<Awaited<ReturnType<typeof loadManifest>>>([]);
  const [file, setFile] = useState("");
  const [msg, setMsg] = useState("");
  const [move, setMove] = useState("idle");
  const set = (patch: Partial<Cfg["mas"]>) => setCfg({ mas: { ...mas, ...patch } });

  useEffect(() => {
    loadManifest().then(setSkins);
    loadUpload().then((data) => setFile(data?.name ?? ""));
  }, []);

  async function upload(next?: File) {
    if (!next) return;
    if (!/\.riv$/i.test(next.name) || next.size > 5 * 1024 * 1024) {
      setMsg("Choose a .riv file up to 5 MB.");
      return;
    }
    try {
      await saveUpload(await next.arrayBuffer(), next.name);
      setFile(next.name);
      set({ skin: "upload", visible: true });
      window.dispatchEvent(new Event("jubeline:mas"));
      setMsg("Saved on this device.");
    } catch {
      setMsg("Couldn’t save the file. Check your device storage.");
    }
  }

  async function remove() {
    await clearUpload();
    if (await loadUpload()) return setMsg("Couldn’t remove the file.");
    setFile("");
    setMsg("");
    if (mas.skin === "upload") set({ skin: "kit" });
    window.dispatchEvent(new Event("jubeline:mas"));
  }

  return (
    <>
      <h3>Mascot</h3>
      <Field name="Show mascot">
        <Sw checked={mas.visible} onChange={(ev) => set({ visible: ev.target.checked })} />
      </Field>
      <Field name="Character">
        <Sel value={mas.skin} onChange={(ev) => set({ skin: ev.target.value })}>
          <option value="kit">Puff</option>
          <option value="puff">Simple Puff</option>
          <option value="pengu">Pengu</option>
          <option value="moon">Moon</option>
          <option value="sun">Sun</option>
          {skins.map((skin) => (
            <option key={skin.id} value={skin.id}>
              {skin.name}
            </option>
          ))}
          {(file || mas.skin === "upload") && (
            <option value="upload" disabled={!file}>
              {file || "Upload needed"}
            </option>
          )}
        </Sel>
      </Field>
      {["kit", "moon", "sun"].includes(mas.skin) && (
        <>
          <Field name="Headphones">
            <Sw checked={mas.headphones} onChange={(ev) => set({ headphones: ev.target.checked })} />
          </Field>
          <div className="mas-stage">
            <div className="mas-preview" aria-live="polite">
              <MascotArt state="idle" move={move === "idle" ? undefined : move} />
            </div>
          </div>
          <div className="mas-head">
            <h3>Animations</h3>
            <Seg
              label="Animation style"
              value={mas.look}
              onChange={(look) => set({ look })}
              options={[
                { id: "smooth", name: "Smooth" },
                { id: "sprites", name: "Sprites" },
              ]}
            />
          </div>
          <div className="mas-moves" role="group" aria-label="Preview an animation">
            {MOVES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={move === m.id}
                onClick={() => setMove(m.id)}
              >
                <span
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(/mascots/${mas.skin === "kit" ? "puff" : mas.skin}/${mas.headphones ? "sheet" : "sheet-bare"}.webp)`,
                    backgroundPosition: `${(100 * 1) / 7}% ${(100 * m.n) / 10}%`,
                  }}
                />
                {m.name}
              </button>
            ))}
          </div>
        </>
      )}
      {mas.skin === "puff" && (
        <>
          <Colors name="Puff color" value={mas.color} list={COLORS} onPick={(color) => set({ color })} />
          <Field name="Accessory">
            <Sel
              value={mas.accessory}
              onChange={(ev) => set({ accessory: ev.target.value as Cfg["mas"]["accessory"] })}
            >
              {ACCESSORIES.map((item) => (
                <option key={item} value={item}>
                  {item[0].toUpperCase() + item.slice(1)}
                </option>
              ))}
            </Sel>
          </Field>
        </>
      )}
      <Field name="Size" hint={Math.round(56 + (mas.size - 80) * 0.21) + " px"}>
        <Slider min={80} max={260} value={mas.size} onChange={(ev) => set({ size: Number(ev.target.value) })} />
      </Field>
      <label className="pref-stack">
        Upload a Rive file
        <input
          type="file"
          accept=".riv"
          onChange={(ev) => {
            void upload(ev.target.files?.[0]);
            ev.target.value = "";
          }}
        />
        <small>Up to 5 MB. Files stay on this device.</small>
      </label>
      {file && (
        <div>
          <Btn onClick={remove}>Remove upload</Btn>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}

export default function Customize() {
  const { cfg, setCfg } = useCfg();

  return (
    <>
      <h3>Appearance</h3>
      <Field name="Theme">
        <Sel value={cfg.thm} onChange={(ev) => setCfg({ thm: ev.target.value as Cfg["thm"] })}>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
          <option value="system">System</option>
        </Sel>
      </Field>
      <Colors
        name="Accent color"
        list={["#b4a4ff", "#88cdff", "#80ded0", "#ffcd83", "#ff918b", "#f59bd6"]}
        value={cfg.accent}
        onPick={(accent) => setCfg({ accent })}
      />
      <Field name="Glass strength" hint={cfg.glass + "%"}>
        <Slider value={cfg.glass} onChange={(ev) => setCfg({ glass: Number(ev.target.value) })} />
      </Field>
      <Field name="Animated background">
        <Sw checked={cfg.motion} onChange={(ev) => setCfg({ motion: ev.target.checked })} />
      </Field>
      <Field name="Intensity" hint={cfg.intensity + "%"}>
        <Slider
          disabled={!cfg.motion}
          value={cfg.intensity}
          onChange={(ev) => setCfg({ intensity: Number(ev.target.value) })}
        />
      </Field>
      <Mascot />
    </>
  );
}
