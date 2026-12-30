import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { AddStaffForm } from "@/components/staff/staff-forms";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { requireManager } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add staff", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

export default async function NewStaffPage({ searchParams }: Props) {
  const manager = await requireManager();
  const role = (await searchParams).role === "owner" ? "owner" : "employee";
  if (role === "owner" && manager.role !== "superadmin") notFound();
  return (
    <StaffShell area="Staff" current="/admin/staff" logOutTo="/admin">
      <TextLink href="/admin/staff">All staff</TextLink>
      <div className="mt-6">
        <PageHeading title={role === "owner" ? "Add the owner" : "Add an employee"}>
          <p>
            You get a temporary password to give to them. They choose their own at the first login, and
            then set up an authenticator app.
          </p>
        </PageHeading>
      </div>
      <div className="mt-12">
        <AddStaffForm role={role} />
      </div>
    </StaffShell>
  );
}
