import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DeleteForm } from "@/components/accounts/delete-form";
import { IssuePasswordForm } from "@/components/accounts/issue-password-form";
import { StatusForm } from "@/components/accounts/status-form";
import { EmailForm } from "@/components/auth/email-form";
import { PageHeading } from "@/components/page-heading";
import { EditStaffForm } from "@/components/staff/staff-forms";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { isEmailConfirmed } from "@/lib/auth/email-change";
import { requireManager } from "@/lib/auth/session";
import {
  changeStaffStatus,
  issueStaffPassword,
  removeStaff,
  resetStaffAuthenticator,
} from "@/lib/staff/actions";
import { findStaff, mayManage } from "@/lib/staff/list";
import { roleNames } from "@/lib/staff/role-names";

export const dynamic = "force-dynamic";
// The name stays out of the title, which browsers keep in their history.
export const metadata: Metadata = { title: "Staff account", robots: { index: false } };

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const manager = await requireManager();
  const id = z.uuid().safeParse((await params).id);
  const member = id.success ? await findStaff(id.data) : null;
  if (!member || !mayManage(manager, member)) notFound();

  return (
    <StaffShell area="Staff" current="/admin/staff" logOutTo="/admin">
      <TextLink href="/admin/staff">All staff</TextLink>
      <div className="mt-6">
        <PageHeading title={member.name}>
          <p>{roleNames[member.role]}</p>
        </PageHeading>
      </div>
      <div className="mt-12 space-y-16">
        <section className="space-y-6">
          <h2 className="text-title font-bold">Details</h2>
          <EditStaffForm
            member={{ id: member.id, name: member.name, username: member.username, email: member.email }}
          />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Email</h2>
          <EmailForm
            account={member.id}
            email={member.email}
            confirmed={await isEmailConfirmed(member.id)}
            of={member.name}
          />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Password</h2>
          <p className="max-w-text">
            {member.temporaryPassword
              ? "They have not replaced their temporary password yet."
              : "They have chosen their own password."}{" "}
            A new password logs them out everywhere. Their authenticator stays.
          </p>
          <IssuePasswordForm id={member.id} issue={issueStaffPassword} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Authenticator</h2>
          <p className="max-w-text">
            For somebody who has lost their authenticator. It removes every authenticator and gives a
            new temporary password too. Only do this if you are sure who is asking.
          </p>
          <IssuePasswordForm
            id={member.id}
            issue={resetStaffAuthenticator}
            label="Reset authenticator and password"
          />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Access</h2>
          <p className="max-w-text">
            {member.disabled
              ? "This account is disabled. They cannot log in."
              : "This account is active. Disabling it logs them out everywhere at once."}
          </p>
          <StatusForm id={member.id} disabled={member.disabled} change={changeStaffStatus} />
        </section>
        <section className="space-y-6">
          <h2 className="text-title font-bold">Delete</h2>
          <p className="max-w-text">
            This removes the account. Everything they wrote stays. It cannot be undone.
          </p>
          <DeleteForm
            id={member.id}
            name={member.name}
            label="Type the name to delete the account"
            remove={removeStaff}
          />
        </section>
      </div>
    </StaffShell>
  );
}
