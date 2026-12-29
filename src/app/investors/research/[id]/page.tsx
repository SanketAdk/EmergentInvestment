import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { EditItemScreen } from "@/components/research/screens/edit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit exclusive research", robots: { index: false } };

type Props = Omit<ComponentProps<typeof EditItemScreen>, "area">;

export default function EditItemPage(props: Props) {
  return <EditItemScreen area="exclusive" {...props} />;
}
