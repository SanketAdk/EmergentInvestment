import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { SettingsScreen } from "@/components/research/screens/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Address, move or delete", robots: { index: false } };

type Props = Omit<ComponentProps<typeof SettingsScreen>, "area">;

export default function ItemSettingsPage(props: Props) {
  return <SettingsScreen area="exclusive" {...props} />;
}
