import type { NextConfig } from "next";

/**
 * Protections for every page. The return page of a sign-in sets its own, stricter ones (app/auth/return).
 * YouTube's player only works when it is told which site shows it, so the referrer policy must keep the site's name.
 */
const guards = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const RULES = "base-uri 'self'; object-src 'none'; form-action 'self'";
/** Not on /embed.html: the macOS and iOS apps show the video through that page, inside their own (features/player/lib/framed.ts). */
const unframed = [
  { key: "Content-Security-Policy", value: `${RULES}; frame-ancestors 'none'` },
  { key: "X-Frame-Options", value: "DENY" },
];

const cfg: NextConfig = {
  headers: async () => [
    { source: "/((?!auth/return/).*)", headers: guards },
    { source: "/((?!auth/return/|embed\\.html$).*)", headers: unframed },
  ],
  output: "standalone",
  devIndicators: false,
  reactStrictMode: true,
  poweredByHeader: false,
};

export default cfg;
