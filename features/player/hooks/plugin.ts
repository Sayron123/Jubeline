/** What Android's app injects into the page. Nothing here needs the @capacitor/core package. */
type Capacitor = {
  getPlatform?: () => string;
  PluginHeaders?: { name: string }[];
  nativePromise: (plugin: string, method: string, options?: object) => Promise<unknown>;
  addListener: (plugin: string, event: string, heard: (data: unknown) => void) => unknown;
};

/**
 * One of the Android app's own plugins (mobile/android/app/src/main/java). Null everywhere else: on the website, on a
 * computer and on an iPhone.
 */
export function phonePlugin(name: string) {
  if (typeof window === "undefined") return null;
  const cap = (window as Window & { Capacitor?: Capacitor }).Capacitor;
  if (cap?.getPlatform?.() !== "android" || !cap.PluginHeaders?.some((header) => header.name === name)) return null;
  return {
    call: (method: string, options?: object) => cap.nativePromise(name, method, options),
    on: (event: string, heard: (data: unknown) => void) => void cap.addListener(name, event, heard),
  };
}
