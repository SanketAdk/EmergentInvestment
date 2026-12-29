import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentView } from "@/components/research/document-view";
import { TextLink } from "@/components/text-link";
import { privateFile } from "@/lib/images/private-file";
import { readLiveDocument } from "@/lib/research/live";

// Never stored, unlike the other public pages. See "Public research pages" in
// section 11 of docs/SPEC.md.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

/** An exclusive item gets the same answer as an address that never existed. */
async function findDocument(params: Props["params"]) {
  const item = await readLiveDocument((await params).slug);
  if (!item) notFound();
  return item;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, summary } = await findDocument(params);
  return { title, description: summary.slice(0, 320) };
}

export default async function DocumentPage({ params }: Props) {
  const item = await findDocument(params);
  return (
    <>
      <DocumentView {...item} pdfHref={privateFile(item.id)} />
      <p className="mx-auto max-w-page px-gutter pb-section">
        <TextLink href="/documents">All documents</TextLink>
      </p>
    </>
  );
}
