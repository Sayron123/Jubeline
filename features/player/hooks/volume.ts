import { useSyncExternalStore } from "react";
import { makeVolume, readingOf } from "../lib/volume";

/** What Android's app injects into the page. Nothing here needs the @capacitor/core package. */
type Capacitor = {
  getPlatform?: () => string;
  PluginHeaders?: { name: string }[];
  nativePromise: (plugin: string, method: string, options?: object) => Promise<unknown>;
  addListener: (plugin: string, event: string, heard: (data: unknown) => void) => unknown;
};

const NAME = "PhoneVolume"; // VolumePlugin.java

function connect() {
  if (typeof window === "undefined") return null;
  const cap = (window as Window & { Capacitor?: Capacitor }).Capacitor;
  if (cap?.getPlatform?.() !== "android" || !cap.PluginHeaders?.some(({ name }) => name === NAME)) return null;
  const volume = makeVolume(async (step) => readingOf(await cap.nativePromise(NAME, "set", { step })));
  const hear = (raw: unknown) => volume.hear(readingOf(raw));
  cap.addListener(NAME, "change", hear);
  cap.nativePromise(NAME, "get").then(hear, () => {});
  return volume;
}

/**
 * The phone's music volume in the Android app, which is then Jubeline's volume too. Null everywhere else: on the
 * website, on a computer and on an iPhone, Jubeline has a volume of its own.
 */
export const phoneVolume = connect();

const none = () => () => {};
const no = () => null;

/** The phone's volume, 0 to 100, or null where Jubeline has its own. */
export const usePhoneVolume = () => useSyncExternalStore(phoneVolume?.subscribe ?? none, phoneVolume?.get ?? no, no);
