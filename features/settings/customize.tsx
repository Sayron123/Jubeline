import { Play, ThumbsUp } from "lucide-react";
import { Btn, Icn, Inp, Slider, Sw } from "@/shared/ui";
import { useReducedMotion } from "@/shared/hooks/motion";
import { useLite } from "@/shared/hooks/phone";
import { FOLLOW_ACCENT, PRESETS, START, tone } from "@/shared/lib/sky";
import { useCfg } from "./provider";
import { MIN_INTENSITY } from "./safe";
import { Choice, Colors, Field } from "./field";
import Mascot from "./mascot";

/** Below this the theme changes a picked color so much that the other theme is worth offering. */
const FAR_OFF = 0.36;

/** A small player. It uses the same CSS variables as the real one, so it needs no props. */
function Preview() {
  return (
    <div className="look-stage" role="img" aria-label="Preview of the player with your colors">
      <div className="look-card">
        <div className="look-art">
          <img src="/mascots/chill.webp" alt="" draggable={false} />
        </div>
        <div className="look-meta">
          <span>
            <strong>Title</strong>
            <small>Artist</small>
          </span>
          <Icn icon={ThumbsUp} size={15} fill="currentColor" />
          <span className="look-play">
            <Icn icon={Play} size={12} fill="currentColor" />
          </span>
        </div>
        <div className="look-seek">
          <i />
        </div>
      </div>
    </div>
  );
}

export default function Customize() {
  const { cfg, setCfg, light, sky } = useCfg();
  const reduced = useReducedMotion();
  const lite = useLite();
  const other = light ? "dark" : "light";
  const muted = sky.fit < FAR_OFF && tone(cfg.sky, 100, !light).fit > sky.fit;

  return (
    <>
      <div>
        <h3>Background</h3>
        <small>Two colors that blend from the top of the window to the bottom.</small>
      </div>
      <div className="look">
        <Preview />
        <div className="look-ends">
          {(["top", "bottom"] as const).map((end) => (
            <label key={end}>
              <Inp
                type="color"
                aria-label={`Background ${end} color`}
                value={cfg.sky[end]}
                onChange={(ev) => setCfg({ sky: { ...cfg.sky, [end]: ev.target.value } })}
              />
              {end === "top" ? "Top" : "Bottom"}
            </label>
          ))}
        </div>
      </div>
      <div className="look-presets" role="group" aria-label="Background presets">
        {PRESETS.map(({ name, top, bottom }) => (
          <button
            key={name}
            type="button"
            aria-pressed={cfg.sky.top === top && cfg.sky.bottom === bottom}
            onClick={() => setCfg({ sky: { top, bottom } })}
          >
            <span aria-hidden style={{ background: `linear-gradient(168deg, ${top}, ${bottom})` }} />
            {name}
          </button>
        ))}
      </div>
      {muted && (
        <div className="pref-note" role="status">
          <small>
            The {light ? "light theme lightens dark" : "dark theme darkens light"} colors so text stays readable.
          </small>
          <Btn onClick={() => setCfg({ thm: other })}>Use {other} theme</Btn>
        </div>
      )}
      <Field name="Color strength" hint={cfg.intensity + "%"}>
        <Slider
          min={MIN_INTENSITY}
          value={cfg.intensity}
          onChange={(ev) => setCfg({ intensity: Number(ev.target.value) })}
        />
      </Field>
      <Field
        name="Animated background"
        hint={
          lite
            ? "Always still on phones and tablets, so the app runs smoothly. Your choice for PCs is kept"
            : reduced
              ? "Paused, because your device asks for less motion"
              : "Off keeps your colors, without movement"
        }
      >
        <Sw disabled={lite} checked={cfg.motion && !lite} onChange={(ev) => setCfg({ motion: ev.target.checked })} />
      </Field>
      <Field name="Light around the video" hint="Takes the colors of the song’s picture and dims while the song is paused. Only on this device">
        <Sw checked={cfg.glow} onChange={(ev) => setCfg({ glow: ev.target.checked })} />
      </Field>
      <h3>Theme and accent</h3>
      <Choice
        name="Theme"
        value={cfg.thm}
        onChange={(thm) => setCfg({ thm })}
        options={[
          { id: "dark", name: "Dark" },
          { id: "light", name: "Light" },
          { id: "system", name: "System" },
        ]}
      />
      <Colors
        name="Accent color"
        hint="Sliders, buttons and selected items. The first color follows your background."
        list={[FOLLOW_ACCENT, START.accent, "#88cdff", "#80ded0", "#ffcd83", "#ff918b", "#f59bd6"]}
        value={cfg.accent}
        onPick={(accent) => setCfg({ accent })}
      />
      <Field name="Glass strength" hint={cfg.glass + "%"}>
        <Slider value={cfg.glass} onChange={(ev) => setCfg({ glass: Number(ev.target.value) })} />
      </Field>
      <Mascot />
    </>
  );
}
