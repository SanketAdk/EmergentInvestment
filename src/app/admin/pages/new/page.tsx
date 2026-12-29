import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { AddPageForm } from "@/components/pages/add-page-form";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add a page", robots: { index: false } };

export default async function NewPage() {
  await requireOwner("/admin");
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin/pages">All pages</TextLink>
      <div className="mt-4">
        <PageHeading title="Add a page">
          <p>It starts as a draft. Visitors do not see it until you publish it.</p>
        </PageHeading>
      </div>
      <div className="mt-10">
        <AddPageForm />
      </div>
    </PrivateShell>
  );
}
