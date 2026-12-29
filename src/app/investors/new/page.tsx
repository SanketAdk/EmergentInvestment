import type { Metadata } from "next";
import { AddInvestorForm } from "@/components/investors/add-investor-form";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { requireOwner } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add an investor", robots: { index: false } };

export default async function NewInvestorPage() {
  await requireOwner("/investors");
  return (
    <PrivateShell area="Investor management" menu={ownerMenu} current="/investors" logOutTo="/investors">
      <PageHeading title="Add an investor" />
      <div className="mt-12">
        <AddInvestorForm />
      </div>
    </PrivateShell>
  );
}
