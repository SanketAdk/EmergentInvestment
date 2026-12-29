import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StillLinks } from "@/components/pages/still-links";
import { LiveShellOrLogin } from "@/components/live-shell";
import { ownerGate } from "@/lib/auth/session";
import { draftImages } from "@/lib/images/draft-images";
import { readStored } from "@/lib/pages/draft";
import { findPage, findVersion } from "@/lib/pages/read";
import { readDetailsOrBuiltIn } from "@/lib/settings/live";
import { PageSections } from "@/sections/display";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
};

/** Only what the preview shows in its frame: a saved version, drawn as visitors would see it. */
export default async function PreviewedPage({ params, searchParams }: Props) {
  // Not requireOwner(): the login page refuses to open in a frame.
  const gate = await ownerGate();
  if (gate.step !== "ready") {
    return <p className="p-8 font-bold">You have been logged out. Log in again to see the preview.</p>;
  }
  const id = z.uuid().safeParse((await params).id);
  const version = z.uuid().optional().safeParse((await searchParams).version);
  if (!id.success || !version.success) notFound();
  const saved = version.data
    ? await findVersion(id.data, version.data)
    : await findPage(id.data);
  if (!saved) notFound();

  const { title, sections } = readStored(saved.content);
  const good = sections.flatMap((result) => ("section" in result ? [result.section] : []));
  return (
    <StillLinks>
      <LiveShellOrLogin>
        <PageSections title={title} sections={good} images={await draftImages(good)} details={await readDetailsOrBuiltIn()} />
      </LiveShellOrLogin>
    </StillLinks>
  );
}
