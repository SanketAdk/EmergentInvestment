import { Archivo, Noto_Sans_Devanagari } from "next/font/google";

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

export const fontVariables = `${archivo.variable} ${devanagari.variable}`;
