import type { Metadata } from "next";
import Link from "next/link";
import { OwnerEntrance } from "@/components/auth/owner-entrance";
import { ButtonLink } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { ownerGate, requireOwner } from "@/lib/auth/session";
import { lastSignInTexts, listInvestors } from "@/lib/investors/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Investors", robots: { index: false } };

export default async function InvestorsPage() {
  const gate = await ownerGate();
  if (gate.step !== "ready") return <OwnerEntrance area="/investors" step={gate.step} />;
  const owner = await requireOwner("/investors");
  const [investors, lastSignIn] = await Promise.all([listInvestors(), lastSignInTexts(owner)]);

  return (
    <PrivateShell area="Investor management" menu={ownerMenu} current="/investors" logOutTo="/investors">
      <PageHeading title="Investors" />
      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href="/investors/new">Add an investor</ButtonLink>
        <ButtonLink href="/investors/research" variant="outline">
          Exclusive research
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
    </PrivateShell>
  );
}
