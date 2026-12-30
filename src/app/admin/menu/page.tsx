import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { MenuEditor } from "@/components/pages/menu-editor";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { readOwnerMenu } from "@/lib/menu/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu", robots: { index: false } };

export default async function MenuPage() {
  await requireStaff("/admin");
  const menu = await readOwnerMenu();
  return (
    <StaffShell area="Site management" current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Menu">
          <p>The links at the top of the public site, in this order.</p>
        </PageHeading>
      </div>
      <div className="mt-10">
        <MenuEditor {...menu} />
      </div>
    </StaffShell>
  );
}
