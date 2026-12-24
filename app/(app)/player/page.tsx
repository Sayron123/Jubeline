import type { Viewport } from "next";
import Player from "@/features/player/ui/player";

/** Lets the phone layout reach the edges of the screen. It keeps clear of the notch itself (styles/phone.css). */
export const viewport: Viewport = { viewportFit: "cover" };

export default function Home() {
  return <Player />;
}
