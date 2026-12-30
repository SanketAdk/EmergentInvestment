import { notFound } from "next/navigation";
import { z } from "zod";
import { ItemPeople } from "@/components/item-people";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { ItemSettings } from "@/components/research/item-settings";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { type Area, areas } from "@/lib/research/area";
import { findItem } from "@/lib/research/read";

type Props = { area: Area; params: Promise<{ id: string }> };

export async function SettingsScreen({ area, params }: Props) {
  const { home, owner, shell, title } = areas[area];
  await requireStaff(owner);
  const id = z.uuid().safeParse((await params).id);
  const item = id.success ? await findItem(area, id.data) : null;
  if (!item) notFound();

  return (
    <StaffShell area={shell} current={owner} logOutTo={owner}>
      <TextLink href={home}>{title}</TextLink>
      <div className="mt-4 mb-10">
        <PageHeading title={`Address, move or delete: ${item.title}`} />
      </div>
      <ItemPeople id={item.id} isPublished={item.state !== "draft"} />
      <ItemSettings
        area={area}
        id={item.id}
        kind={item.kind}
        title={item.title}
        slug={item.slug}
        isDraft={item.state === "draft"}
      />
    </StaffShell>
  );
}
