import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { siteOrigin } from "../shared/lib/origin.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The only variables that reach the bundle. All are public, so never add a server key here. */
const PUBLIC = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

/** Builds the UI that ships inside the desktop and mobile apps. Needs APP_URL, the hosted site it talks to. */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, ["APP_URL", ...PUBLIC]);
  const site = siteOrigin(env.APP_URL, mode === "development");
  return {
    root: root + "spa",
    publicDir: root + "public",
    envDir: false,
    build: {
      outDir: root + "spa/dist",
      emptyOutDir: true,
      target: "es2022",
      chunkSizeWarningLimit: 1000, // loaded from disk, not over the network
      rolldownOptions: {
        // "use client" only means something to Next.js.
        onLog: (level, log, next) => log.code !== "MODULE_LEVEL_DIRECTIVE" && next(level, log),
      },
    },
    define: {
      "process.env.APP_SITE": JSON.stringify(site),
      // An empty value counts as missing, as it does for an unset GitHub variable.
      ...Object.fromEntries(PUBLIC.map((name) => ["process.env." + name, JSON.stringify(env[name] || null)])),
    },
    resolve: {
      alias: [
        { find: "@/shared/nav", replacement: root + "spa/nav.tsx" },
        { find: /^@\//, replacement: root },
      ],
    },
    plugins: [
      {
        // Phones don't get the on-device voices, so their apps don't carry the engine.
        name: "no-pc-voices-on-phones",
        closeBundle: () => void (mode === "mobile" && rmSync(root + "spa/dist/vendor/kokoro", { recursive: true, force: true })),
      },
      {
        name: "no-next",
        enforce: "pre",
        resolveId(id) {
          if (/^next(\/|$)/.test(id)) throw new Error(`The app bundle must not import ${id}. Use @/shared/nav.`);
        },
      },
    ],
  };
});
