import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StillLinks } from "@/components/pages/still-links";
import { DocumentView } from "@/components/research/document-view";
import { LiveHeaderOrLogin } from "@/components/site-header";
import { SiteShell } from "@/components/site-shell";
import { ownerGate } from "@/lib/auth/session";
import { privateImages } from "@/lib/images/draft-images";
import { privateFile } from "@/lib/images/private-file";
import { readStored } from "@/lib/research/draft";
import { findItem, findVersion } from "@/lib/research/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
};

/** Only what the preview shows in its frame: a saved version, drawn as visitors would see it. */
export default async function PreviewedItem({ params, searchParams }: Props) {
  // Not requireOwner(): the login page refuses to open in a frame.
  const gate = await ownerGate();
  if (gate.step !== "ready") {
    return <p className="p-8 font-bold">You have been logged out. Log in again to see the preview.</p>;
  }
  const id = z.uuid().safeParse((await params).id);
  const version = z.uuid().optional().safeParse((await searchParams).version);
  // An exclusive item is not found here, whatever the version.
  const item = id.success && version.success ? await findItem(id.data) : null;
  if (!item || !version.success) notFound();
  const saved = version.data ? await findVersion(item.id, version.data) : item;
  if (!saved) notFound();

  const draft = readStored(saved.content);
  return (
    <StillLinks>
      <SiteShell header={<LiveHeaderOrLogin />}>
        <DocumentView
          {...draft}
          images={await privateImages(draft.cover ? [draft.cover.mediaId] : [])}
          pdfHref={draft.fileId ? privateFile(draft.fileId) : undefined}
        />
      </SiteShell>
    </StillLinks>
  );
}
