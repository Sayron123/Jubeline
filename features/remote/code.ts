/** Pairing codes: 8 characters, 0-9 and A-F. create_pair_code() in supabase/migrations makes them. */
export const CODE_LENGTH = 8;

/**
 * The link's fragment, so the code never reaches a server or its logs.
 * Not "#code=": the auth client reads fragments too and takes that for a sign-in reply.
 */
const MARK = "#pair=";

/** The part of a text that can be a code, without the link around it, spaces and dashes. */
function bare(text: string): string {
  const at = text.indexOf(MARK);
  return (at < 0 ? text : text.slice(at + MARK.length))
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

/**
 * Reads a code as people type or paste it: any case, with spaces or dashes, or as the whole link.
 * Codes have no letters O, I or L, so those are read as the digits they look like.
 *
 * @returns the 8 characters, or null when the text is not one full code
 */
export function parseCode(text: string): string | null {
  const code = bare(text);
  return /^[0-9A-F]+$/.test(code) && code.length === CODE_LENGTH ? code : null;
}

/**
 * What the code boxes hold after the person typed or pasted. Characters no code has are left out.
 *
 * @param before - what they held. It stays when the text is too long to be a code, as in a full text field.
 */
export function typedCode(text: string, before: string): string {
  const typed = bare(text);
  return typed.length > CODE_LENGTH ? before : typed.replace(/[^0-9A-F]/g, "");
}

/** The address a phone opens to pair. `remote` is the full address of the remote page. */
export const pairLink = (remote: string, code: string) => remote + MARK + code;

/** Whether an address fragment (location.hash) is a pairing link, valid or not. */
export const isPairHash = (hash: string) => hash.startsWith(MARK);
