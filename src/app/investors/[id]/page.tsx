import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DeleteForm } from "@/components/accounts/delete-form";
import { IssuePasswordForm } from "@/components/accounts/issue-password-form";
import { StatusForm } from "@/components/accounts/status-form";
import { EditInvestorForm } from "@/components/investors/edit-investor-form";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { changeInvestorStatus, issuePassword, removeInvestor } from "@/lib/investors/actions";
import { findInvestor } from "@/lib/investors/list";

export const dynamic = "force-dynamic";
// The name stays out of the title, which browsers keep in their history.
export const metadata: Metadata = { title: "Investor", robots: { index: false } };

export default async function InvestorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("/investors");
  const id = z.uuid().safeParse((await params).id);
  const investor = id.success ? await findInvestor(id.data) : null;
  if (!investor) notFound();

  return (
    <StaffShell area="Investor management" current="/investors" logOutTo="/investors">
      <TextLink href="/investors">All investors</TextLink>
      <div className="mt-6">
        <PageHeading title={investor.name} />
      </div>
      <div className="mt-12 space-y-16">
        <section className="space-y-6">
          <h2 className="text-title font-bold">Details</h2>
          <EditInvestorForm investor={investor} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Password</h2>
          <p className="max-w-text">
            {investor.temporaryPassword
              ? "They have not replaced their temporary password yet."
              : "They have chosen their own password."}{" "}
            A new password logs them out everywhere, and they must replace it when they next log in.
          </p>
          <IssuePasswordForm id={investor.id} issue={issuePassword} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Access</h2>
          <p className="max-w-text">
            {investor.disabled
              ? "This account is disabled. They cannot log in."
              : "This account is active. Disabling it logs them out everywhere at once."}
          </p>
          <StatusForm id={investor.id} disabled={investor.disabled} change={changeInvestorStatus} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Delete</h2>
          <p className="max-w-text">
            This removes the account and everything that was opened to it. It cannot be undone.
          </p>
          <DeleteForm
            id={investor.id}
            name={investor.name}
            label="Type the investor's name to delete the account"
            remove={removeInvestor}
          />
        </section>
      </div>
    </StaffShell>
  );
}
