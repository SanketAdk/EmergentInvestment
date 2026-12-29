import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { PreviewScreen } from "@/components/research/screens/preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = Omit<ComponentProps<typeof PreviewScreen>, "area">;

export default function PreviewPage(props: Props) {
  return <PreviewScreen area="exclusive" {...props} />;
}
