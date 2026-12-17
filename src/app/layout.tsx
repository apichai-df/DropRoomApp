import type { Metadata } from "next";
import { Outfit, Noto_Sans_Thai } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageProvider";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  variable: "--font-noto-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DropRoom — Instant No-Login File & Text Sharing",
  description:
    "Instant cross-device file and text-snippet sharing powered by Google Drive API with zero end-user login.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${outfit.variable} ${notoSansThai.variable}`}>
      <body className="antialiased selection:bg-indigo-500/30 selection:text-cyan-200">
        <div className="cyber-bg" aria-hidden="true" />
        <LanguageProvider>
          <div className="relative z-10 min-h-screen flex flex-col">{children}</div>
        </LanguageProvider>
      </body>
    </html>
  );
}
