import type { ReactNode } from "react";
import { CountVisit } from "@/components/count-visit";
import { LiveShell } from "@/components/live-shell";

/** Stored with each page, so a change to the menu or the settings refreshes every public page. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <LiveShell>{children}</LiveShell>
      <CountVisit />
    </>
  );
}
