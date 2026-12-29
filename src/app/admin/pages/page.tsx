import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { PageList } from "@/components/pages/page-list";
import { RefreshSite } from "@/components/pages/refresh-site";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { requireOwner } from "@/lib/auth/session";
import { homeSlug, pathOf } from "@/lib/pages/address";
import { listPages } from "@/lib/pages/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pages", robots: { index: false } };

export default async function PagesPage() {
  await requireOwner("/admin");
  const pages = await listPages();
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <PageHeading title="Pages" />
      <ButtonLink href="/admin/pages/new" className="mt-8">
        Add a page
      </ButtonLink>
      <div className="mt-10">
        <PageList
          pages={pages.map((page) => ({
            ...page,
            path: pathOf(page.slug),
            isHome: page.slug === homeSlug,
          }))}
        />
      </div>
      <section className="mt-12 space-y-4">
        <h2 className="text-title font-bold">Does the site show an old page?</h2>
        <p className="max-w-text">
          The site refreshes by itself when you publish. If a visitor still gets an older page, refresh
          it here.
        </p>
        <RefreshSite />
      </section>
    </PrivateShell>
  );
}
