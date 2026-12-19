import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./teams.css";
import { TeamSession } from "@/components/teams/TeamSession";
import { AppShell } from "@/components/shell/AppShell";
import { Providers } from "@/components/shell/Providers";

export const metadata: Metadata = {
  title: "XMUM Compass",
  applicationName: "XMUM Compass",
  icons: { icon: "/brand/pwa/favicon.png", apple: "/brand/pwa/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Compass", statusBarStyle: "default" },
  description: "One calm place for your timetable, deadlines, campus map, clubs, fees and a campus AI agent. Prototype with demo data.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;650;700;750;800;900&display=swap" rel="stylesheet" />
      </head>
      <body>
        <TeamSession><Providers>
          <AppShell>{children}</AppShell>
        </Providers></TeamSession>
      </body>
    </html>
  );
}
