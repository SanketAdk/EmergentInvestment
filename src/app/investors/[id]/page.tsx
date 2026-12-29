import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DeleteInvestorForm } from "@/components/investors/delete-investor-form";
import { EditInvestorForm } from "@/components/investors/edit-investor-form";
import { IssuePasswordForm } from "@/components/investors/issue-password-form";
import { StatusForm } from "@/components/investors/status-form";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { findInvestor } from "@/lib/investors/list";

export const dynamic = "force-dynamic";
// The name stays out of the title, which browsers keep in their history.
export const metadata: Metadata = { title: "Investor", robots: { index: false } };

export default async function InvestorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/investors");
  const id = z.uuid().safeParse((await params).id);
  const investor = id.success ? await findInvestor(id.data) : null;
  if (!investor) notFound();

  return (
    <PrivateShell area="Investor management" menu={ownerMenu} current="/investors" logOutTo="/investors">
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
          <IssuePasswordForm id={investor.id} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Access</h2>
          <p className="max-w-text">
            {investor.disabled
              ? "This account is disabled. They cannot log in."
              : "This account is active. Disabling it logs them out everywhere at once."}
          </p>
          <StatusForm id={investor.id} disabled={investor.disabled} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Delete</h2>
          <p className="max-w-text">
            This removes the account and everything that was opened to it. It cannot be undone.
          </p>
          <DeleteInvestorForm id={investor.id} name={investor.name} />
        </section>
      </div>
    </PrivateShell>
  );
}
