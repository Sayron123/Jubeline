import type { Metadata, Viewport } from "next";
import RegisterSW from "@/features/install/sw";
import "@fontsource-variable/inter";
import "./globals.css";
import "@/styles/tokens.css";
import "@/styles/glass.css";
import Sky from "@/shared/ui/sky";
import { Prefs } from "@/features/settings/provider";

export const metadata: Metadata = {
  title: "Jubeline",
  description: "A YouTube music remote with queue and playlists.",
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Prefs>
          <Sky />
          {children}
          <RegisterSW />
        </Prefs>
      </body>
    </html>
  );
}
