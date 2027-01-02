import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono, Rajdhani } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import DoubleClickTheme from "@/components/double-click-theme";
import { AccountNotice } from "@/components/account/account-notice";
import { ConnectionBar } from "@/components/connection-bar";
import { ServiceWorker } from "@/components/service-worker";
import { TopProgress } from "@/components/top-progress";
import { Toaster } from "@/components/ui/sonner";
import { SITE_PREVIEW, SITE_URL } from "@/lib/previews/preview";

import { Playwrite_BE_WAL } from "next/font/google";

const playwrite = Playwrite_BE_WAL({
  variable: "--font-playwrite",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Game Arena",
    template: "%s | Game Arena",
  },
  description:
    "Ludo, Dames, Échecs, Tetris, Rally et Ikibuguzo : joue seul, à deux sur le même écran ou en ligne avec tes amis.",
  ...SITE_PREVIEW,
  icons: {
    icon: "/game-arena.png",
    apple: "/icons/apple-180.png",
  },
  appleWebApp: { title: "Game Arena" },
};

/** The page goes up to the edges of the screen: `env(safe-area-inset-*)` keeps the buttons off them. */
export const viewport: Viewport = { themeColor: "#33207a", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} ${rajdhani.variable} ${playwrite.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body>
        <Suspense>
          <TopProgress />
        </Suspense>
        <ServiceWorker />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <DoubleClickTheme>
            <ConnectionBar />
            {children}
            <AccountNotice />
            {/* Toast feedback for admin actions (and future surfaces). */}
            <Toaster position="bottom-right" richColors />
          </DoubleClickTheme>
        </ThemeProvider>
      </body>
    </html>
  );
}
