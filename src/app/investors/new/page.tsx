import type { Metadata } from "next";
import { AddInvestorForm } from "@/components/investors/add-investor-form";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { requireStaff } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add an investor", robots: { index: false } };

export default async function NewInvestorPage() {
  await requireStaff("/investors");
  return (
    <StaffShell area="Investor management" current="/investors" logOutTo="/investors">
      <PageHeading title="Add an investor" />
      <div className="mt-12">
        <AddInvestorForm />
      </div>
    </StaffShell>
  );
}
