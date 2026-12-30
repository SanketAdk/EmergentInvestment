import type { Metadata } from "next";
import { PublicListPage } from "@/components/research/public-list-page";
import { feedAddress } from "@/lib/research/feed";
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

export default function DocumentsPage() {
  return <PublicListPage kind="document" title="Documents" />;
}
