/** Which sections Settings offers. No browser code, so it can be tested. */

/** Sections that make no sense without a keyboard. */
const KEYBOARD: readonly string[] = ["Shortcuts"];

/**
 * @param all - every section, in order
 * @param chosen - the name of the section the person picked
 * @param phone - the phone layout or the phone app
 * @returns the sections to offer, and the one to show. A chosen section that is not offered now gives way to the first
 *   one, and is back when the layout changes back.
 */
export function offered<T extends { name: string }>(all: readonly T[], chosen: string, phone: boolean) {
  const tabs = phone ? all.filter(({ name }) => !KEYBOARD.includes(name)) : all;
  return { tabs, shown: tabs.find(({ name }) => name === chosen) ?? tabs[0] };
}
