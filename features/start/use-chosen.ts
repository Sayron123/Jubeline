import { useSyncExternalStore } from "react";
import { makeChosen } from "./chosen";

const chosen = makeChosen(() => localStorage);
const NONE: string[] = [];

export const toggleKind = chosen.toggle;

/** The ids of the chosen kinds. None on the server. */
export const useChosen = () => useSyncExternalStore(chosen.subscribe, chosen.get, () => NONE);
