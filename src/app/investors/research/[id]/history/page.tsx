import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { HistoryScreen } from "@/components/research/screens/history";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "History", robots: { index: false } };

type Props = Omit<ComponentProps<typeof HistoryScreen>, "area">;

export default function HistoryPage(props: Props) {
  return <HistoryScreen area="exclusive" {...props} />;
}
