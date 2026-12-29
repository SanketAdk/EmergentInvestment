"use client";

import { buttonStyle } from "@/components/button";
import { Logo } from "@/components/logo";
import { fontVariables } from "./fonts";
import "./globals.css";

/**
 * Shown with status 500 when a page cannot be made, for example while the
 * database cannot be reached. Next.js never stores that answer, so the page is
 * tried again on the next visit. It replaces the root layout, and works without
 * JavaScript.
 */
export default function GlobalError() {
  return (
    <html lang="en" className={fontVariables}>
      <body className="theme-light font-sans text-body antialiased">
        <title>Temporarily unavailable | Emergent Investment</title>
        <main className="mx-auto max-w-page px-gutter py-section">
          <Logo />
          <h1 className="mt-16 max-w-[18ch] text-heading font-extrabold tracking-tight">
            This page is temporarily unavailable
          </h1>
          <p className="mt-8 max-w-text text-lead">
            Something went wrong on our side. Please try again in a few minutes.
          </p>
          {/* An empty address loads the same page again. */}
          <a href="" className={`mt-10 ${buttonStyle("solid")}`}>
            Try again
          </a>
        </main>
      </body>
    </html>
  );
}
