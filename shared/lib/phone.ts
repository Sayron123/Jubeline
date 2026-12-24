/** What is known about the screen. The hooks in shared/hooks/phone.ts read it from the browser. */
export type Screen = {
  /** The page is at most 749px wide. */
  narrow: boolean;
  /** It runs in the desktop app. */
  desktop: boolean;
  /** The device is a phone or tablet (shared/lib/device.ts). */
  handheld: boolean;
  /** The shorter side of the whole screen in CSS pixels. Turning the phone or opening its keyboard doesn't change it. */
  side: number;
};

/** Android's own line between phones and tablets. */
const TABLET_SIDE = 600;

/**
 * Whether the player uses the phone layout: on every narrow page, and on a phone that is held sideways, which can be
 * wider than 749px. Tablets keep the PC layout. The desktop app never uses it, however small its window is.
 */
export const isPhoneLayout = ({ narrow, desktop, handheld, side }: Screen) =>
  !desktop && (narrow || (handheld && side < TABLET_SIDE));

/** Whether to leave out what old graphics chips can't keep up with: blur, the moving background and large shadows. */
export const isLite = ({ narrow, desktop, handheld }: Screen) => !desktop && (narrow || handheld);
