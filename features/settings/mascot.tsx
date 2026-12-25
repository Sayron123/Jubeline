import { useCallback, useState } from "react";
import { useLite, usePhone, useTouchOnly } from "@/shared/hooks/phone";
import { Btn, Seg, Slider, Sw } from "@/shared/ui";
import { MascotArt } from "@/features/mas/mas";
import { MOVES } from "@/features/mas/sprite";
import { ACCESSORIES, COLORS, PENGU_MOVES, SPRITES, clearUpload, loadManifest, loadUpload, lookKey, mascotWidth, moveOf, saveUpload, shownMove } from "@/features/mas/prefs";
import type { Cfg } from "./cfg";
import { useCfg } from "./provider";
import { Choice, Colors, Field } from "./field";

/** A small picture of each Pengu animation: one row of squares in the order of PENGU_MOVES. */
function still(index: number) {
  return {
    backgroundImage: "url(/mascots/pengu/picker.webp)",
    backgroundSize: `${PENGU_MOVES.length * 100}% 100%`,
    backgroundPosition: `${(index * 100) / (PENGU_MOVES.length - 1)}% 0`,
  };
}

/** The Mascot section of Settings > Customize. */
export default function Mascot() {
  const { cfg, setCfg } = useCfg();
  const mas = cfg.mas;
  const lite = useLite();
  const phone = usePhone();
  const touchOnly = useTouchOnly();
  const style = lookKey(lite);
  const [skins, setSkins] = useState<Awaited<ReturnType<typeof loadManifest>>>([]);
  const [file, setFile] = useState("");
  const [msg, setMsg] = useState("");
  const set = (patch: Partial<Cfg["mas"]>) => setCfg({ mas: { ...mas, ...patch } });

  const pengu = mas.skin === "pengu";
  /** Whether the mascot plays an animation of its own, which stops it from looking at the cursor. */
  const playing = moveOf(mas.skin, mas.move) !== undefined;
  /** A Rive file can follow the pointer by itself, over its own picture. */
  const canFollow = mas.skin === "upload" || skins.some(({ id }) => id === mas.skin);

  /** Runs once, when the section appears. */
  const load = useCallback(() => {
    void loadManifest().then(setSkins);
    void loadUpload().then((data) => setFile(data?.name ?? ""));
    return () => {};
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
      <h3 ref={load}>Mascot</h3>
      <Field name="Show mascot">
        <Sw checked={mas.visible} onChange={(ev) => set({ visible: ev.target.checked })} />
      </Field>
      <Choice
        name="Character"
        value={mas.skin}
        onChange={(skin) => set({ skin })}
        options={[
          { id: "kit", name: "Puff" },
          { id: "puff", name: "Simple Puff" },
          { id: "pengu", name: "Pengu" },
          { id: "moon", name: "Moon" },
          { id: "sun", name: "Sun" },
          ...skins.map(({ id, name }) => ({ id, name })),
          ...(file || mas.skin === "upload" ? [{ id: "upload", name: file || "Upload needed", disabled: !file }] : []),
        ]}
      />
      {!touchOnly && (SPRITES[mas.skin] || pengu || canFollow) && (
        <Field name="Follow cursor" hint={
            canFollow
              ? "Only if the Rive file reacts to the pointer"
              : playing
                ? "Off while an animation is chosen. Pick Idle to use it"
                : "Looks at your cursor while it is idle"
          }>
          <Sw checked={mas.follow} onChange={(ev) => set({ follow: ev.target.checked })} />
        </Field>
      )}
      {(SPRITES[mas.skin] || pengu) && (
        <>
          {!pengu && (
            <Field name="Headphones">
              <Sw checked={mas.headphones} onChange={(ev) => set({ headphones: ev.target.checked })} />
            </Field>
          )}
          <div className="mas-stage">
            <div className="mas-preview" aria-live="polite">
              <MascotArt state="idle" />
            </div>
          </div>
          <div className="mas-head">
            <h3>Animations</h3>
            {!pengu && (
              <Seg
                label="Animation style"
                value={mas[style]}
                onChange={(look) => set({ [style]: look })}
                options={[
                  { id: "smooth", name: "Smooth" },
                  { id: "sprites", name: "Sprites" },
                ]}
              />
            )}
          </div>
          <p className="mas-note">
            What the mascot does while you relax or listen.
            {lite &&
              (pengu
                ? " It moves in simpler steps on phones and tablets, so the app runs smoothly."
                : " Sprites is lighter. Smooth looks smoother but uses more battery.")}
          </p>
          <div className="mas-moves" role="group" aria-label="Animation while you relax or listen">
            {(pengu ? PENGU_MOVES : MOVES).map((m, index) => (
              <button key={m.id} type="button" aria-pressed={shownMove(mas.skin, mas.move) === m.id} onClick={() => set({ move: m.id })}>
                <span
                  aria-hidden="true"
                  className={pengu ? "square" : undefined}
                  style={{
                    ...(pengu ? still(index) : {
                      backgroundImage: `url(/mascots/${SPRITES[mas.skin]}/${mas.headphones ? "sheet" : "sheet-bare"}.webp)`,
                      backgroundPosition: `${(100 * 1) / 7}% ${(100 * ("n" in m ? m.n : 0)) / 10}%`,
                    }),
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
          <Choice
            name="Accessory"
            value={mas.accessory}
            onChange={(accessory) => set({ accessory })}
            options={ACCESSORIES.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }))}
          />
        </>
      )}
      <Field name="Size" hint={mascotWidth(mas.size, phone) + " px"}>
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
