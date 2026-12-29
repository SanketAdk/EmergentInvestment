import type { ReactNode } from "react";
import { LiveHeader } from "@/components/site-header";
import { SiteShell } from "@/components/site-shell";

/** Stored with each page, so a change to the menu refreshes every public page. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <SiteShell header={<LiveHeader />}>{children}</SiteShell>;
}
