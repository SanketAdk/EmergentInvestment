import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { PageHeading } from "@/components/page-heading";
import { PrivateShell, portalMenu } from "@/components/private-shell";
import { requireInvestor } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage() {
  const investor = await requireInvestor();
  return (
    <PrivateShell area="Investor portal" menu={portalMenu} current="/portal/account" logOutTo="/login">
      <PageHeading title="Your account" />
      <div className="mt-12 space-y-16">
        <section className="max-w-text space-y-2 wrap-break-word">
          <h2 className="text-title font-bold">Your details</h2>
          <p>{investor.fullName}</p>
          {investor.email ? <p>{investor.email}</p> : null}
          {investor.phone ? <p>{investor.phone}</p> : null}
          <p className="text-small text-muted">Contact us if something here is wrong.</p>
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Change password</h2>
          <ChangePasswordForm />
        </section>
      </div>
    </PrivateShell>
  );
}
