import { useSyncExternalStore } from "react";
import { makeChoice } from "../lib/size";

/** One choice for every player on the page, so it stays when the player is left and opened again. */
export const choice = makeChoice(() => localStorage);

const no = () => false;

/** Whether the small video is chosen. False on the server, which never draws the player itself. */
export const useSmallVideo = () => useSyncExternalStore(choice.subscribe, choice.isSmall, no);
