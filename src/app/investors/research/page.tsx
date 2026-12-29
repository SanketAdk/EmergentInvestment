import type { Metadata } from "next";
import { ResearchListScreen } from "@/components/research/screens/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Exclusive research", robots: { index: false } };

export default function ResearchPage() {
  return <ResearchListScreen area="exclusive" />;
}
