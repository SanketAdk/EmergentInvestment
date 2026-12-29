import type { Metadata } from "next";
import { PageNotFound } from "@/components/page-not-found";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = { title: "Page not found" };

/** For the private areas. It is made at build time, without a database, so it has no menu. */
export default function NotFound() {
  return (
    <SiteShell>
      <PageNotFound />
    </SiteShell>
  );
}
