import { SquarePlay, TvMinimalPlay } from "lucide-react";
import { choice, useSmallVideo } from "../hooks/size";
import Tool from "./tool";

/** Switches between the normal video and the small one. Its name says what a press does. */
export function SizeButton({ offered }: { offered: boolean }) {
  const small = useSmallVideo();
  return offered && <Tool name={small ? "Normal video" : "Small video"} icon={small ? TvMinimalPlay : SquarePlay} className="size-go" onClick={choice.toggle} />;
}
