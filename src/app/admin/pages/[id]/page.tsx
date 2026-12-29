import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { PageEditor } from "@/components/pages/page-editor";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { homeSlug, pathOf } from "@/lib/pages/address";
import { findPage } from "@/lib/pages/read";
import { readValues } from "@/sections/editor-values";
import { readSections } from "@/sections/registry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit page", robots: { index: false } };

const words = z.string().catch("");
const stored = z.object({
  title: words,
  searchTitle: words,
  searchDescription: words,
  sections: z.unknown(),
});

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const page = id.success ? await findPage(id.data) : null;
  if (!page) notFound();

  const { sections, ...rest } = stored.parse(page.content);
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
        version={page.version}
        values={{
          ...rest,
          sections: readValues(readSections(sections), () => crypto.randomUUID()),
        }}
      />
    </PrivateShell>
  );
}
