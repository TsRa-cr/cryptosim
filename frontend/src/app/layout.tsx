import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { PWARegister } from "@/components/PWARegister";
import { SettingsProvider } from "@/lib/settings";
import { AuthProvider } from "@/components/AuthProvider";
import { AuthGate } from "@/components/AuthGate";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "CryptoSim Pro",
  description: "Simulation-only crypto paper trading for education and practice.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    title: "CryptoSim Pro",
    statusBarStyle: "black-translucent"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#080b10"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={`${inter.variable} min-h-screen bg-ink text-slate-100 antialiased`}>
        <SettingsProvider>
          <AuthProvider>
            <PWARegister />
            <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col border-x border-line/50 bg-ink shadow-soft">
              <main className="safe-top flex-1 px-4 pb-40">
                <AuthGate>{children}</AuthGate>
              </main>
              <BottomNav />
            </div>
          </AuthProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
