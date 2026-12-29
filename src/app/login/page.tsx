import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Investor Login",
  robots: { index: false },
};

/** A placeholder. Stage 4 builds the real login. */
export default function LoginPage() {
  return (
    <SiteShell>
      <section className="mx-auto max-w-page px-gutter py-section">
        <PageHeading title="Investor Login">
          <p>Login is not available yet.</p>
        </PageHeading>
      </section>
    </SiteShell>
  );
}
