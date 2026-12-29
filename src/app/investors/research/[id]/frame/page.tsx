import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { FrameScreen } from "@/components/research/screens/frame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = Omit<ComponentProps<typeof FrameScreen>, "area">;

export default function PreviewedItem(props: Props) {
  return <FrameScreen area="exclusive" {...props} />;
}
