import { useSyncExternalStore } from "react";
import { inApp } from "@/shared/lib/site";
import { parseCode } from "./code";
import { NOT_A_CODE, NO_CAMERA, NO_SITE_CAMERA, SCAN_FAILED } from "./words";

/** What the phone apps inject into the page. Nothing here needs the @capacitor/core package. */
type Capacitor = {
  PluginHeaders?: { name: string }[];
  nativePromise: <T>(plugin: string, method: string, options: object) => Promise<T>;
};

const NAME = "CapacitorBarcodeScanner"; // @capacitor/barcode-scanner in mobile/package.json
const CANCELLED = "OS-PLUG-BARC-0006";
const DENIED = "OS-PLUG-BARC-0007";

/** Reads codes in the browser itself. Chrome on Android, macOS and ChromeOS has it. */
type Detector = {
  new (options: { formats: string[] }): { detect: (from: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
  getSupportedFormats: () => Promise<string[]>;
};

/** What a scan gave: the code, what went wrong, or null when the person closed the scanner. */
export type Scan = { code: string } | { error: string } | null;

const LOOK_MS = 150;
/** A single picture can fail while the camera starts. This many in a row mean that reading doesn't work. */
const MOST_FAILS = 10;

const detector = () => (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;

const app = () => (typeof window === "undefined" ? undefined : (window as Window & { Capacitor?: Capacitor }).Capacitor);

/** Whether this phone app has the scanner, or this browser can read codes. Older apps and other browsers can't. */
const canScan = () =>
  inApp ? !!app()?.PluginHeaders?.some(({ name }) => name === NAME) : !!detector() && !!navigator.mediaDevices?.getUserMedia;

const never = () => () => {};
export const useCanScan = () => useSyncExternalStore(never, canScan, () => false);

/** What was scanned is only ever read as a code: an address in it is never opened. */
function read(text: unknown): Scan {
  const code = typeof text === "string" && text.length <= 300 ? parseCode(text) : null;
  return code ? { code } : { error: NOT_A_CODE };
}

/**
 * Reads a code with the camera in a browser and shows the picture in `video`. The picture never leaves the page. It
 * ends by itself when the page is hidden, so the camera is never on out of sight.
 *
 * @returns stops the camera, without an answer
 */
export function watchCamera(video: HTMLVideoElement, done: (res: Scan) => void) {
  let over = false;
  let fails = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stream: MediaStream | undefined;

  const stop = () => {
    over = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    document.removeEventListener("visibilitychange", hidden);
  };
  const end = (res: Scan) => {
    if (over) return;
    stop();
    done(res);
  };
  const hidden = () => {
    if (document.hidden) end(null);
  };
  document.addEventListener("visibilitychange", hidden);

  void (async () => {
    try {
      const Reader = detector()!;
      if (!(await Reader.getSupportedFormats()).includes("qr_code")) return end({ error: SCAN_FAILED });
      if (over) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (over) return stop(); // closed while the browser was asking
      video.srcObject = stream;
      await video.play();
      const reader = new Reader({ formats: ["qr_code"] });
      const look = async () => {
        const found = await reader.detect(video).catch(() => null);
        if (over) return;
        fails = found ? 0 : fails + 1;
        if (found?.length) return end(read(found[0].rawValue));
        if (fails >= MOST_FAILS) return end({ error: SCAN_FAILED });
        timer = setTimeout(look, LOOK_MS);
      };
      await look();
    } catch (err) {
      end({ error: (err as Error | null)?.name === "NotAllowedError" ? NO_SITE_CAMERA : SCAN_FAILED });
    }
  })();
  return stop;
}

/** Opens the app's own scanner. The phone asks for the camera here, on the first scan and not before. */
export async function scanInApp(): Promise<Scan> {
  try {
    const { ScanResult } = await app()!.nativePromise<{ ScanResult?: unknown }>(NAME, "scanBarcode", {
      hint: 0, // QR codes only
      scanInstructions: "Point at the QR code on your PC",
      scanButton: false,
      scanText: " ",
      cameraDirection: 1, // back
      scanOrientation: 3, // follows the phone
      cancelButtonAccessibilityLabel: "Close the scanner",
      torchButtonOnAccessibilityLabel: "Turn the light off",
      torchButtonOffAccessibilityLabel: "Turn the light on",
      android: { scanningLibrary: "zxing" }, // reads the picture on the phone, without Google Play services
    });
    return read(ScanResult);
  } catch (err) {
    const { code } = (err ?? {}) as { code?: string };
    if (code === CANCELLED) return null;
    return { error: code === DENIED ? NO_CAMERA : SCAN_FAILED };
  }
}
