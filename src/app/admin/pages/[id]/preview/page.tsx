import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { PreviewFrame } from "@/components/pages/preview-frame";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { requireOwner } from "@/lib/auth/session";
import { findPage, findVersion } from "@/lib/pages/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
};

const link = "inline-block py-1 underline decoration-2 underline-offset-4 hover:decoration-4";

export default async function PreviewPage({ params, searchParams }: Props) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const version = z.uuid().optional().safeParse((await searchParams).version);
  const page = id.success && version.success ? await findPage(id.data) : null;
  if (!page || !version.success) notFound();
  const old = version.data ? await findVersion(page.id, version.data) : null;
  if (version.data && !old) notFound();

  const editor = `/admin/pages/${page.id}`;
  const frame = `${editor}/frame${version.data ? `?version=${version.data}` : ""}`;
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      {/* Full page loads, so that the editor always opens the newest version. */}
      <div className="flex flex-wrap gap-x-6">
        <a href={editor} className={link}>
          Back to editing
        </a>
        <a href={`${editor}/history`} className={link}>
          History
        </a>
      </div>
      <div className="mt-4 mb-6">
        <PageHeading title={`Preview: ${page.title}`}>
          <p>
            {old ? `An older version, saved on ${old.savedAt}.` : "The newest draft."} Only you can
            see this. Links do not open here.
          </p>
        </PageHeading>
      </div>
      <PreviewFrame address={frame} />
    </PrivateShell>
  );
}
