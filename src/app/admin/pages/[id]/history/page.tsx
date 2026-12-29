import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { PageVersions } from "@/components/pages/version-list";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { requireOwner } from "@/lib/auth/session";
import { findPage, listVersions } from "@/lib/pages/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "History", robots: { index: false } };

export default async function HistoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const page = id.success ? await findPage(id.data) : null;
  if (!page) notFound();

  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <a
        href={`/admin/pages/${page.id}`}
        className="inline-block py-1 underline decoration-2 underline-offset-4 hover:decoration-4"
      >
        Back to editing
      </a>
      <div className="mt-4 mb-10">
        <PageHeading title={`History: ${page.title}`}>
          <p>
            Every saved draft and published version, newest first. Drafts older than the latest 30 are
            removed. Published versions are always kept. Restoring one makes a new draft and removes
            nothing.
          </p>
        </PageHeading>
      </div>
      <PageVersions id={page.id} versions={await listVersions(page.id)} />
    </PrivateShell>
  );
}
