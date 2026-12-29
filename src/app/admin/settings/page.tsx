import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { SettingsForms } from "@/components/settings/settings-forms";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { readSettings } from "@/lib/settings/save";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  await requireOwner("/admin");
  const settings = await readSettings();
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Settings" />
      </div>
      <div className="mt-10">
        <SettingsForms {...settings} />
      </div>
    </PrivateShell>
  );
}
