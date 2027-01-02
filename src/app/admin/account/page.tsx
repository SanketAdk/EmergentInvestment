import type { Metadata } from "next";
import { AuthenticatorList } from "@/components/auth/authenticator-list";
import { AuthenticatorSetup } from "@/components/auth/authenticator-setup";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { EmailForm } from "@/components/auth/email-form";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { listAuthenticators, mostAuthenticators } from "@/lib/auth/authenticator";
import { isEmailConfirmed } from "@/lib/auth/email-change";
import { requireStaff } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const fullDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "Asia/Kathmandu",
});

export default async function StaffAccountPage() {
  const caller = await requireStaff("/admin");
  const [authenticators, confirmed] = await Promise.all([
    listAuthenticators(),
    isEmailConfirmed(caller.id),
  ]);
  return (
    <StaffShell area="Your account" current="/admin/account" logOutTo="/admin">
      <PageHeading title="Your account" />
      <div className="mt-12 space-y-16">
        <section className="space-y-6">
          <h2 className="text-title font-bold">Authenticators</h2>
          <AuthenticatorList
            authenticators={authenticators.map(({ id, name, addedAt }) => ({
              id,
              name,
              added: fullDate.format(new Date(addedAt)),
            }))}
          />
          <AuthenticatorSetup
            area="/admin"
            label="Add a backup authenticator"
            full={authenticators.length >= mostAuthenticators}
          />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Email</h2>
          <EmailForm account={caller.id} email={caller.email} confirmed={confirmed} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Change password</h2>
          <ChangePasswordForm area="/admin" />
        </section>
      </div>
    </StaffShell>
  );
}
