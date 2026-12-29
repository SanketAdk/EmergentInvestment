import { ButtonLink, buttonStyle } from "@/components/button";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { StorageNotice } from "@/components/research/storage-notice";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { formatFullDate } from "@/lib/research-list";
import { type Area, areas, readingPath, stateLabel } from "@/lib/research/area";
import { kinds } from "@/lib/research/kinds";
import { listItems, storageUsed } from "@/lib/research/read";
import { readersText } from "@/lib/research/readers";

export async function ResearchListScreen({ area }: { area: Area }) {
  const { home, intro, owner, shell, title } = areas[area];
  await requireOwner(owner);
  const [items, used] = await Promise.all([listItems(area), storageUsed()]);
  return (
    <PrivateShell area={shell} menu={ownerMenu} current={owner} logOutTo={owner}>
      <TextLink href={owner}>{owner === "/admin" ? "Website" : "Investors"}</TextLink>
      <div className="mt-4">
        <PageHeading title={title}>
          <p>{intro}</p>
        </PageHeading>
      </div>
      <div className="mt-8 space-y-6">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`${home}/new?kind=article`}>Add an article</ButtonLink>
          <ButtonLink href={`${home}/new`}>Add a PDF</ButtonLink>
        </div>
        <StorageNotice used={used} />
      </div>
      {items.length === 0 ? (
        <p className="mt-10 text-muted">There is nothing here yet.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-t-2 border-ink">
          {items.map(({ id, kind, title: name, date, slug, state, readers, savedAt }) => (
            <li
              key={id}
              className="grid gap-x-8 gap-y-3 py-6 wrap-break-word md:grid-cols-[2fr_2fr_auto] md:items-center"
            >
              <div className="min-w-0">
                <h2 className="text-title font-bold">{name}</h2>
                <p className="text-small text-muted">
                  {kinds[kind].name}
                  {date ? `, ${formatFullDate(date)}` : ""}
                </p>
                <p className="text-small text-muted">{readingPath(area, kind, slug)}</p>
              </div>
              <div className="min-w-0">
                <p className="font-bold">{stateLabel(area, state)}</p>
                {area === "exclusive" ? <p>{readersText(readers)}</p> : null}
                <p className="text-small text-muted">Last saved: {savedAt}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* A full page load, so that the Back button asks before leaving the editor. */}
                <a
                  href={`${home}/${id}`}
                  aria-label={`Edit ${name}`}
                  className={buttonStyle("solid", "small")}
                >
                  Edit
                </a>
                <a
                  href={`${home}/${id}/settings`}
                  aria-label={`Address, move or delete: ${name}`}
                  className={buttonStyle("outline", "small")}
                >
                  Address, move or delete
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PrivateShell>
  );
}
