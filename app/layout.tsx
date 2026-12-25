import { connection } from "next/server";
import type { Metadata, Viewport } from "next";
import RegisterSW from "@/features/install/sw";
import "@fontsource-variable/nunito";
import "@fontsource-variable/inter";
import "./globals.css";
import "@/styles/tokens.css";
import "@/styles/glass.css";
import NativeBar from "@/features/dev/bar";
import Sky from "@/shared/ui/sky";
import { Prefs } from "@/features/settings/provider";

export const metadata: Metadata = {
  title: "Jubeline",
  description: "A music player that works with YouTube, with a queue and playlists.",
  applicationName: "Jubeline",
  appleWebApp: { capable: true, title: "Jubeline", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const docker = process.env.DOCKER === "1";
  if (docker) await connection();
  const env = process.env;
  return (
    <html
      lang="en"
      data-docker={docker ? "1" : undefined}
      data-sb={docker ? env.NEXT_PUBLIC_SUPABASE_URL : undefined}
      data-pub={docker ? env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : undefined}
    >
      <body>
        <Prefs>
          <Sky />
          <NativeBar />
          {children}
          <RegisterSW />
        </Prefs>
      </body>
    </html>
  );
}
