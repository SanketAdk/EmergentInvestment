import type { Metadata } from "next";
import { Button } from "@/components/button";
import { FormField, SelectField } from "@/components/form-field";
import { PageHeading } from "@/components/page-heading";
import { PrivateShell, portalMenu } from "@/components/private-shell";
import { portalList } from "@/components/research/reading-view";
import { ResearchList } from "@/components/research-list";
import { requireInvestor } from "@/lib/auth/session";
import { listReadableItems } from "@/lib/research/portal";
import { readWelcome } from "@/lib/settings/welcome";
import { categoriesOf, searchItems, searchShape } from "@/lib/research/search";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Library", robots: { index: false } };

type Props = { searchParams: Promise<{ q?: string | string[]; category?: string | string[] }> };

export default async function PortalPage({ searchParams }: Props) {
  const investor = await requireInvestor();
  const search = searchShape.parse(await searchParams);
  const [all, welcome] = await Promise.all([listReadableItems(), readWelcome()]);
  const found = searchItems(all, search);
  const isSearching = Boolean(search.q || search.category);
  return (
    <PrivateShell area="Investor portal" menu={portalMenu} current="/portal" logOutTo="/login">
      <PageHeading title="Library">
        <p className="wrap-break-word">Welcome, {investor.fullName}.</p>
        {welcome ? <p className="mt-4 wrap-break-word whitespace-pre-line">{welcome}</p> : null}
      </PageHeading>
      {all.length > 0 ? (
        // An ordinary form, so it works before any script has loaded.
        <form
          method="get"
          action="/portal"
          role="search"
          aria-label="Research"
          className="mt-10 grid max-w-page gap-4 md:grid-cols-[2fr_1fr_auto] md:items-end"
        >
          <FormField
            name="q"
            type="search"
            label="Search titles, summaries and tags"
            defaultValue={search.q}
            maxLength={200}
          />
          <SelectField
            id="category"
            name="category"
            label="Category"
            defaultValue={search.category}
            options={[
              { value: "", label: "All categories" },
              ...categoriesOf(all).map((category) => ({ value: category, label: category })),
            ]}
          />
          <Button type="submit">Search</Button>
        </form>
      ) : null}
      {isSearching ? (
        <p className="mt-6">
          {found.length === 1 ? "1 item found." : `${found.length} items found.`}{" "}
          {/* A full page load, which also empties the fields above. */}
          <a href={portalList.href} className="font-bold underline decoration-2 underline-offset-4">
            Show everything
          </a>
        </p>
      ) : null}
      <div className="mt-10">
        <ResearchList
          items={found}
          fullLoad
          emptyText={isSearching ? "Try other words, or another category." : undefined}
        />
      </div>
    </PrivateShell>
  );
}
