import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { PageEditor } from "@/components/pages/page-editor";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { homeSlug, pathOf } from "@/lib/pages/address";
import { readStored } from "@/lib/pages/draft";
import { findPage } from "@/lib/pages/read";
import { readValues } from "@/sections/editor-values";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit page", robots: { index: false } };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const page = id.success ? await findPage(id.data) : null;
  if (!page) notFound();

  const { sections, ...rest } = readStored(page.content);
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin/pages">All pages</TextLink>
      <div className="mt-4 mb-6">
        <PageHeading title={`Edit: ${page.title}`} />
      </div>
      <PageEditor
        id={page.id}
        path={pathOf(page.slug)}
        isHome={page.slug === homeSlug}
        state={page.state}
        inMenu={page.inMenu}
        version={page.version}
        values={{
          ...rest,
          sections: readValues(sections, () => crypto.randomUUID()),
        }}
      />
    </PrivateShell>
  );
}
