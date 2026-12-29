import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { MenuEditor } from "@/components/pages/menu-editor";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { readOwnerMenu } from "@/lib/menu/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu", robots: { index: false } };

export default async function MenuPage() {
  await requireOwner("/admin");
  const menu = await readOwnerMenu();
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Menu">
          <p>The links at the top of the public site, in this order.</p>
        </PageHeading>
      </div>
      <div className="mt-10">
        <MenuEditor {...menu} />
      </div>
    </PrivateShell>
  );
}
