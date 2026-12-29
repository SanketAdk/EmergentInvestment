import type { Metadata } from "next";
import { AuthenticatorList } from "@/components/auth/authenticator-list";
import { AuthenticatorSetup } from "@/components/auth/authenticator-setup";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { listAuthenticators, mostAuthenticators } from "@/lib/auth/authenticator";
import { requireOwner } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const fullDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "Asia/Kathmandu",
});

export default async function OwnerAccountPage() {
  await requireOwner("/admin");
  const authenticators = await listAuthenticators();
  return (
    <PrivateShell area="Owner" menu={ownerMenu} current="/admin/account" logOutTo="/admin">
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
          <h2 className="text-title font-bold">Change password</h2>
          <ChangePasswordForm area="/admin" />
        </section>
      </div>
    </PrivateShell>
  );
}
