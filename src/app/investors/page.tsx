import type { Metadata } from "next";
import Link from "next/link";
import { StaffEntrance } from "@/components/auth/staff-entrance";
import { ButtonLink } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { staffGate, requireStaff } from "@/lib/auth/session";
import { lastSignInTexts, listInvestors } from "@/lib/investors/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Investors", robots: { index: false } };

export default async function InvestorsPage() {
  const gate = await staffGate();
  if (gate.step !== "ready") return <StaffEntrance area="/investors" step={gate.step} />;
  const staff = await requireStaff("/investors");
  const investors = await listInvestors();
  const lastSignIn = await lastSignInTexts(staff, investors);

  return (
    <StaffShell area="Investor management" current="/investors" logOutTo="/investors">
      <PageHeading title="Investors" />
      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href="/investors/new">Add an investor</ButtonLink>
        <ButtonLink href="/investors/research" variant="outline">
          Exclusive research
        </ButtonLink>
        <ButtonLink href="/investors/copies" variant="outline">
          Look up a copy
        </ButtonLink>
      </div>
      {investors.length === 0 ? (
        <p className="mt-16 text-muted">No investors yet.</p>
      ) : (
        <ul className="mt-16 divide-y divide-line border-t-2 border-ink">
          {investors.map(({ id, name, email, phone, disabled, temporaryPassword }) => (
            <li key={id} className="grid gap-x-8 gap-y-3 py-8 wrap-break-word md:grid-cols-3">
              <div className="min-w-0">
                <h2 className="text-title font-bold">
                  <Link
                    href={`/investors/${id}`}
                    prefetch={false}
                    className="underline-offset-4 hover:underline"
                  >
                    {name}
                  </Link>
                </h2>
              </div>
              <div className="min-w-0">
                {email ? <p>{email}</p> : null}
                {phone ? <p>{phone}</p> : null}
              </div>
              <div className="min-w-0">
                <p className="font-bold">
                  {disabled ? "Disabled" : "Active"}
                  {temporaryPassword ? ", on a temporary password" : ""}
                </p>
                <p className="text-small text-muted">Last sign-in: {lastSignIn(id)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </StaffShell>
  );
}
