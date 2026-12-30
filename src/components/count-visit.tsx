"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isPrivatePath } from "@/lib/security-headers";

/**
 * Reports that a public page was shown: its address and nothing else. No cookie,
 * no identifier, and nothing is kept in the browser. It belongs only in the
 * layout of the public site, never in a private area or a preview.
 */
export function CountVisit() {
  const path = usePathname();
  useEffect(() => {
    // A browser that says it is run by a program.
    if (navigator.webdriver) return;
    // An unknown address in a private area is answered by the "not found" of the
    // public site, with this in it.
    if (isPrivatePath(path)) return;
    // In a moment, so that a page that is left at once, or shown twice by React
    // during development, is counted once or not at all.
    const timer = setTimeout(() => {
      void fetch("/count.json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
        keepalive: true,
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [path]);
  return null;
}
