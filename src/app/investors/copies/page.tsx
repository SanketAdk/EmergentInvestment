import type { Metadata } from "next";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { Notice } from "@/components/notice";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { findCopy } from "@/lib/pdf-copies/find";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Look up a copy", robots: { index: false } };

type Props = { searchParams: Promise<{ number?: string | string[] }> };

/** Who got the copy of an exclusive PDF with this number on its pages. */
export default async function CopiesPage({ searchParams }: Props) {
  await requireStaff("/investors");
  const { number } = await searchParams;
  const typed = typeof number === "string" ? number.slice(0, 40) : "";
  const copy = typed ? await findCopy(typed) : null;

  return (
    <StaffShell area="Investor management" current="/investors" logOutTo="/investors">
      <TextLink href="/investors">Investors</TextLink>
      <div className="mt-4 mb-10">
        <PageHeading title="Look up a copy">
          <p>
            Each page of an exclusive PDF that an investor downloads shows a number, such as “No.
            ABCD-2345”. Type it here to see whose copy it is.
          </p>
        </PageHeading>
      </div>
      <form method="get" className="space-y-6">
        <FormField
          name="number"
          label="Number on the copy"
          defaultValue={typed}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          required
        />
        <Button type="submit">Look up</Button>
      </form>
      {copy ? (
        <dl className="mt-12 max-w-text space-y-5 border-t-2 border-ink pt-6 wrap-break-word">
          <Row name="Number">{copy.number}</Row>
          <Row name="Investor">
            {copy.investor.hasAccount ? (
              <TextLink href={`/investors/${copy.investor.id}`}>{copy.investor.name}</TextLink>
            ) : (
              `${copy.investor.name} (the account is deleted)`
            )}
          </Row>
          <Row name="PDF">{copy.item.title}</Row>
          <Row name="When">{copy.at}</Row>
          <Row name="Result">{copy.state}</Row>
        </dl>
      ) : typed ? (
        <div className="mt-12">
          <Notice title="No copy has this number.">
            <p>
              Check each letter and digit. The numbers never have 0, 1, I, L, O or U. Records of
              old copies are deleted after a time.
            </p>
          </Notice>
        </div>
      ) : null}
    </StaffShell>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-small text-muted">{name}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}
