import { useState } from "react";
import { useCfg } from "@/features/settings/provider";
import { GRID, glowVars, lightsOf, type Lights } from "../lib/glow";
import "@/styles/glow.css";

/** The colors of the picture's sides, or null where the browser won't tell. */
function read(img: HTMLImageElement): Lights | null {
  const canvas = document.createElement("canvas");
  canvas.width = GRID.w;
  canvas.height = GRID.h;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(img, 0, 0, GRID.w, GRID.h);
  try {
    return lightsOf(pen.getImageData(0, 0, GRID.w, GRID.h).data);
  } catch {
    return null;
  }
}

type Props = { /** The song's picture. */ src: string; playing: boolean };

/**
 * Light behind and around the video, in the colors of the song's picture. It dims while the song pauses. It lies behind
 * everything and never on the video.
 */
export default function Glow({ src, playing }: Props) {
  const { cfg, light } = useCfg();
  // The last song's light stays until the new picture is there, so one fades into the other.
  const [lights, setLights] = useState<Lights | null>(null);
  return (
    <div className="glow" aria-hidden data-lit={lights ? "" : undefined} data-playing={playing || undefined} data-moves={cfg.motion || undefined} style={lights ? glowVars(lights, light) : undefined}>
      <img key={src} src={src} alt="" crossOrigin="anonymous" hidden onLoad={(ev) => setLights(read(ev.currentTarget))} onError={() => setLights(null)} />
      <i />
      <i />
    </div>
  );
}
