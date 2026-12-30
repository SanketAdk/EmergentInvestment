import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { SettingsForms } from "@/components/settings/settings-forms";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { readSettings } from "@/lib/settings/save";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  await requireStaff("/admin");
  const settings = await readSettings();
  return (
    <StaffShell area="Site management" current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Settings" />
      </div>
      <div className="mt-10">
        <SettingsForms {...settings} />
      </div>
    </StaffShell>
  );
}
