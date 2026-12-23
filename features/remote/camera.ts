import { inApp } from "@/shared/lib/site";
import { parseCode } from "./code";
import { NOT_A_CODE, NO_CAMERA, SCAN_FAILED } from "./words";

/** What the phone apps inject into the page. Nothing here needs the @capacitor/core package. */
type Capacitor = {
  PluginHeaders?: { name: string }[];
  nativePromise: <T>(plugin: string, method: string, options: object) => Promise<T>;
};

const NAME = "CapacitorBarcodeScanner"; // @capacitor/barcode-scanner in mobile/package.json
const CANCELLED = "OS-PLUG-BARC-0006";
const DENIED = "OS-PLUG-BARC-0007";

const app = () => (typeof window === "undefined" ? undefined : (window as Window & { Capacitor?: Capacitor }).Capacitor);

/** Whether this is a phone app with the scanner. Older apps and browsers have none. */
export const canScan = () => inApp && !!app()?.PluginHeaders?.some(({ name }) => name === NAME);

/**
 * Opens the app's own scanner. The phone asks for the camera here, on the first scan and not before.
 * What was scanned is only ever read as a code: an address in it is never opened.
 *
 * @returns the code, what went wrong, or null when the person closed the scanner
 */
export async function scanCode(): Promise<{ code: string } | { error: string } | null> {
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
    const code = typeof ScanResult === "string" && ScanResult.length <= 300 ? parseCode(ScanResult) : null;
    return code ? { code } : { error: NOT_A_CODE };
  } catch (err) {
    const { code } = (err ?? {}) as { code?: string };
    if (code === CANCELLED) return null;
    return { error: code === DENIED ? NO_CAMERA : SCAN_FAILED };
  }
}
