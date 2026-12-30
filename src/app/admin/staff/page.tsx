import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { HandoverForm } from "@/components/staff/staff-forms";
import { StaffShell } from "@/components/staff-shell";
import { requireManager } from "@/lib/auth/session";
import { listStaff, mayManage, mostEmployees } from "@/lib/staff/list";
import { roleNames } from "@/lib/staff/role-names";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff", robots: { index: false } };

export default async function StaffPage() {
  const manager = await requireManager();
  const staff = await listStaff();
  const employees = staff.filter(({ role }) => role === "employee");
  const owner = staff.find(({ role }) => role === "owner");
  const isSuperadmin = manager.role === "superadmin";
  const mayBecomeOwner = employees.filter(({ disabled }) => !disabled);

  return (
    <StaffShell area="Staff" current="/admin/staff" logOutTo="/admin">
      <PageHeading title="Staff">
        <p>
          Employees do all the daily work on the website and with investors. They do not see this
          page, and cannot change staff accounts. There can be {mostEmployees} employees. A disabled
          one counts too.
        </p>
      </PageHeading>
      <div className="mt-10 flex flex-wrap gap-3">
        {employees.length < mostEmployees ? (
          <ButtonLink href="/admin/staff/new">Add an employee</ButtonLink>
        ) : null}
        {isSuperadmin && !owner ? (
          <ButtonLink href="/admin/staff/new?role=owner" variant="outline">
            Add the owner
          </ButtonLink>
        ) : null}
      </div>
      <ul className="mt-16 divide-y divide-line border-t-2 border-ink">
        {staff.map((member) => {
          const { id, role, name, username, email, disabled, temporaryPassword } = member;
          return (
            <li key={id} className="grid gap-x-8 gap-y-3 py-8 wrap-break-word md:grid-cols-3">
              <div className="min-w-0">
                <h2 className="text-title font-bold">
                  {mayManage(manager, member) ? (
                    <Link
                      href={`/admin/staff/${id}`}
                      prefetch={false}
                      className="underline underline-offset-4"
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </h2>
                {id === manager.id ? <p className="text-small text-muted">This is you</p> : null}
              </div>
              <div className="min-w-0">
                {username ? <p>{username}</p> : null}
                {email ? <p>{email}</p> : null}
              </div>
              <div className="min-w-0">
                <p className="font-bold">{roleNames[role]}</p>
                <p className="text-small text-muted">
                  {disabled ? "Disabled" : "Active"}
                  {temporaryPassword ? ", on a temporary password" : ""}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {isSuperadmin && owner ? (
        <section className="mt-16 space-y-6 border-t-2 border-ink pt-8">
          <h2 className="text-title font-bold">Hand over the role of owner</h2>
          <p className="max-w-text">
            {owner.name} and the person you choose change places in one step. {owner.name} becomes an
            employee. Both are logged out and log in again.
          </p>
          {mayBecomeOwner.length > 0 ? (
            <HandoverForm
              owner={{ id: owner.id, name: owner.name, username: owner.username, email: owner.email }}
              employees={mayBecomeOwner.map(({ id, name }) => ({ id, name }))}
            />
          ) : (
            <p className="text-muted">There is no active employee to hand over to.</p>
          )}
        </section>
      ) : null}
    </StaffShell>
  );
}
