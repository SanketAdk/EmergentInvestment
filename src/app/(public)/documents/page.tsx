import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { ResearchList } from "@/components/research-list";
import { feedAddress } from "@/lib/research/feed";
import { listLiveItems } from "@/lib/research/live";
import { site } from "@/lib/site";

// Never stored, unlike the other public pages. See "Public research pages" in
// section 11 of docs/SPEC.md.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Documents",
  description: "Public research documents from Emergent Investment, as PDF files.",
  alternates: {
    canonical: `${site.url}/documents`,
    types: { "application/rss+xml": `${site.url}${feedAddress}` },
  },
};

export default async function DocumentsPage() {
  const items = await listLiveItems("document");
  return (
    <div className="mx-auto max-w-page px-gutter py-section">
      <PageHeading title="Documents" />
      <div className="mt-16">
        <ResearchList items={items} />
      </div>
    </div>
  );
}
