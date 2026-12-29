import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { ItemEditor } from "@/components/research/item-editor";
import { StorageNotice } from "@/components/research/storage-notice";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { hasDamagedText, readStored } from "@/lib/research/draft";
import { itemPath } from "@/lib/research/kinds";
import { warnFromBytes } from "@/lib/research/pdf-rules";
import { findItem, findPdf, storageUsed, usedCategories } from "@/lib/research/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit research", robots: { index: false } };

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const found = id.success ? await findItem(id.data) : null;
  if (!found) notFound();

  const item = readStored(found.content);
  const [pdf, categories, used] = await Promise.all([
    findPdf(found.id, item.fileId),
    usedCategories(),
    storageUsed(),
  ]);
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin/research">Public research</TextLink>
      <div className="mt-4 mb-6 space-y-6">
        <PageHeading title={`Edit: ${found.title}`} />
        {used !== null && used > warnFromBytes ? <StorageNotice used={used} /> : null}
      </div>
      <ItemEditor
        id={found.id}
        kind={found.kind}
        isDamaged={hasDamagedText(found.content)}
        path={itemPath(found.kind, found.slug)}
        state={found.state}
        version={found.version}
        item={item}
        pdf={pdf}
        categories={categories}
      />
    </PrivateShell>
  );
}
