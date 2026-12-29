import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { PrivateShell, portalMenu } from "@/components/private-shell";
import { ResearchList } from "@/components/research-list";
import { requireInvestor } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Library", robots: { index: false } };

export default async function PortalPage() {
  const investor = await requireInvestor();
  return (
    <PrivateShell area="Investor portal" menu={portalMenu} current="/portal" logOutTo="/login">
      <PageHeading title="Library">
        <p className="wrap-break-word">Welcome, {investor.fullName}.</p>
      </PageHeading>
      <div className="mt-16">
        {/* Stage 6 fills this. */}
        <ResearchList items={[]} />
      </div>
    </PrivateShell>
  );
}
