import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { ItemVersions } from "@/components/research/item-versions";
import { requireOwner } from "@/lib/auth/session";
import { type Area, areas } from "@/lib/research/area";
import { findItem, listVersions } from "@/lib/research/read";

type Props = { area: Area; params: Promise<{ id: string }> };

export async function HistoryScreen({ area, params }: Props) {
  const { home, owner, shell } = areas[area];
  await requireOwner(owner);
  const id = z.uuid().safeParse((await params).id);
  const item = id.success ? await findItem(area, id.data) : null;
  if (!item) notFound();

  return (
    <PrivateShell area={shell} menu={ownerMenu} current={owner} logOutTo={owner}>
      <a
        href={`${home}/${item.id}`}
        className="inline-block py-1 underline decoration-2 underline-offset-4 hover:decoration-4"
      >
        Back to editing
      </a>
      <div className="mt-4 mb-10">
        <PageHeading title={`History: ${item.title}`}>
          <p>
            Every saved draft and published version with its PDF, newest first. Drafts older than the
            latest 30 are removed. Published versions are always kept. Restoring one makes a new
            draft and removes nothing.
          </p>
        </PageHeading>
      </div>
      <ItemVersions area={area} id={item.id} versions={await listVersions(item.id)} />
    </PrivateShell>
  );
}
