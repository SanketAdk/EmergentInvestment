import type { Metadata } from "next";
import { PublicListPage } from "@/components/research/public-list-page";
import { feedAddress } from "@/lib/research/feed";
import { site } from "@/lib/site";

// Never stored, unlike the other public pages. See "Public research pages" in
// section 11 of docs/SPEC.md.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Insights",
  description: "Public research articles from Emergent Investment.",
  alternates: {
    canonical: `${site.url}/insights`,
    types: { "application/rss+xml": `${site.url}${feedAddress}` },
  },
};

export default function InsightsPage() {
  return <PublicListPage kind="article" title="Insights" />;
}
