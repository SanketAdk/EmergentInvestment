import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { ItemSettings } from "@/components/research/item-settings";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { findItem } from "@/lib/research/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Address or delete", robots: { index: false } };

export default async function ItemSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner("/admin");
  const id = z.uuid().safeParse((await params).id);
  const item = id.success ? await findItem(id.data) : null;
  if (!item) notFound();

  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin/research">Public research</TextLink>
      <div className="mt-4 mb-10">
        <PageHeading title={`Address or delete: ${item.title}`} />
      </div>
      <ItemSettings
        id={item.id}
        kind={item.kind}
        title={item.title}
        slug={item.slug}
        isDraft={item.state === "draft"}
      />
    </PrivateShell>
  );
}
