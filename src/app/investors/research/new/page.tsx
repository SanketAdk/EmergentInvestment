import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { NewItemScreen } from "@/components/research/screens/new";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add exclusive research", robots: { index: false } };

type Props = Omit<ComponentProps<typeof NewItemScreen>, "area">;

export default function NewItemPage(props: Props) {
  return <NewItemScreen area="exclusive" {...props} />;
}
