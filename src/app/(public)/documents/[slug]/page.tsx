import type { Metadata } from "next";
import { PublicItemPage, publicItemMetadata } from "@/components/research/public-item-page";

// Never stored, unlike the other public pages. See "Public research pages" in
// section 11 of docs/SPEC.md.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return publicItemMetadata({ kind: "document", slug: (await params).slug });
}

export default async function DocumentPage({ params }: Props) {
  return <PublicItemPage kind="document" slug={(await params).slug} />;
}
