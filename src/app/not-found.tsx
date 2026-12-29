import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <SiteShell>
      <section className="mx-auto max-w-page px-gutter py-section">
        <PageHeading title="Page not found" />
        <ButtonLink href="/" className="mt-10">
          Go to the home page
        </ButtonLink>
      </section>
    </SiteShell>
  );
}
