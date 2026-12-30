import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ItemPeople } from "@/components/item-people";
import { PageHeading } from "@/components/page-heading";
import { PageSettingsForms } from "@/components/pages/page-settings-forms";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { homeSlug } from "@/lib/pages/address";
import { findPage } from "@/lib/pages/read";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Address, menu or delete", robots: { index: false } };

export default async function PageSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("/admin");
  const id = z.uuid().safeParse((await params).id);
  const page = id.success ? await findPage(id.data) : null;
  if (!page) notFound();

  return (
    <StaffShell area="Site management" current="/admin" logOutTo="/admin">
      <TextLink href="/admin/pages">All pages</TextLink>
      <div className="mt-4">
        <PageHeading title={page.title} />
      </div>
      <div className="mt-10">
        <ItemPeople id={page.id} isPublished={page.state !== "draft"} />
        {page.slug === homeSlug ? (
          <p className="max-w-text">
            The home page is always at the start of the site. It cannot be moved or deleted, and
            the logo links to it, so it is not in the menu.
          </p>
        ) : (
          <PageSettingsForms
            id={page.id}
            title={page.title}
            slug={page.slug}
            isDraft={page.state === "draft"}
            inMenu={page.inMenu}
          />
        )}
      </div>
    </StaffShell>
  );
}
