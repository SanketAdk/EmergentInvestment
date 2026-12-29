import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Emergent Investment",
    template: "%s | Emergent Investment",
  },
  description: "Investment research from Kathmandu.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="theme-light flex min-h-dvh flex-col font-sans text-body antialiased">
        {children}
      </body>
    </html>
  );
}
