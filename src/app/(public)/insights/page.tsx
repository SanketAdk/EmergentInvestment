import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { ResearchList } from "@/components/research-list";
import { listLiveItems } from "@/lib/research/live";

// Never stored, unlike the other public pages. See "Public research pages" in
// section 11 of docs/SPEC.md.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Insights",
  description: "Public research articles from Emergent Investment.",
};

export default async function InsightsPage() {
  const items = await listLiveItems("article");
  return (
    <div className="mx-auto max-w-page px-gutter py-section">
      <PageHeading title="Insights" />
      <div className="mt-16">
        <ResearchList items={items} />
      </div>
    </div>
  );
}
