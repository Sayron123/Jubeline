import { createHash } from "node:crypto";
import { PAGE, SCRIPT, STYLE } from "@/features/auth/handoff";

const only = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

/**
 * Not a page.tsx on purpose: the site's layout starts the Supabase client, which would try to use the code
 * in this address itself. This page must load nothing else and pass the address to nobody.
 */
const headers = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
  "content-security-policy": `default-src 'none'; script-src ${only(SCRIPT)}; style-src ${only(STYLE)}; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
};

export const GET = () => new Response(PAGE, { headers });
