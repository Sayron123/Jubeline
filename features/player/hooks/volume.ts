import { useSyncExternalStore } from "react";
import { makeVolume, readingOf } from "../lib/volume";
import { phonePlugin } from "./plugin";

function connect() {
  const phone = phonePlugin("PhoneVolume"); // VolumePlugin.java
  if (!phone) return null;
  const volume = makeVolume(async (step) => readingOf(await phone.call("set", { step })));
  const hear = (raw: unknown) => volume.hear(readingOf(raw));
  phone.on("change", hear);
  phone.call("get").then(hear, () => {});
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
