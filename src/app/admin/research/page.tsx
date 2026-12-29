import type { Metadata } from "next";
import { ButtonLink, buttonStyle } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { StorageNotice } from "@/components/research/storage-notice";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { formatFullDate } from "@/lib/research-list";
import { itemPath, kinds } from "@/lib/research/kinds";
import { listItems, storageUsed } from "@/lib/research/read";
import { stateLabels } from "@/lib/research/state";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Public research", robots: { index: false } };

export default async function ResearchPage() {
  await requireOwner("/admin");
  const [items, used] = await Promise.all([listItems(), storageUsed()]);
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Public research">
          <p>Everyone can read what you publish here.</p>
        </PageHeading>
      </div>
      <div className="mt-8 space-y-6">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/admin/research/new?kind=article">Add an article</ButtonLink>
          <ButtonLink href="/admin/research/new">Add a PDF</ButtonLink>
        </div>
        <StorageNotice used={used} />
      </div>
      {items.length === 0 ? (
        <p className="mt-10 text-muted">There is nothing here yet.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-t-2 border-ink">
          {items.map(({ id, kind, title, date, slug, state, savedAt }) => (
            <li
              key={id}
              className="grid gap-x-8 gap-y-3 py-6 wrap-break-word md:grid-cols-[2fr_2fr_auto] md:items-center"
            >
              <div className="min-w-0">
                <h2 className="text-title font-bold">{title}</h2>
                <p className="text-small text-muted">
                  {kinds[kind].name}
                  {date ? `, ${formatFullDate(date)}` : ""}
                </p>
                <p className="text-small text-muted">{itemPath(kind, slug)}</p>
              </div>
              <div className="min-w-0">
                <p className="font-bold">{stateLabels[state]}</p>
                <p className="text-small text-muted">Last saved: {savedAt}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* A full page load, so that the Back button asks before leaving the editor. */}
                <a
                  href={`/admin/research/${id}`}
                  aria-label={`Edit ${title}`}
                  className={buttonStyle("solid", "small")}
                >
                  Edit
                </a>
                <a
                  href={`/admin/research/${id}/settings`}
                  aria-label={`Address or delete: ${title}`}
                  className={buttonStyle("outline", "small")}
                >
                  Address or delete
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PrivateShell>
  );
}
