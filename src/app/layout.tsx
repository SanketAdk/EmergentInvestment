import type { Metadata } from "next";
import { Archivo, Noto_Sans_Devanagari } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  variable: "--font-archivo",
});

// Archivo has no Devanagari. The browser fetches this only for Nepali text.
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "Emergent Investment",
    template: "%s | Emergent Investment",
  },
  description: "Investment research from Kathmandu.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${devanagari.variable}`}>
      <body className="theme-light flex min-h-dvh flex-col font-sans text-body antialiased">
        {children}
      </body>
    </html>
  );
}
