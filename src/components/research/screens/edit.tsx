import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { ItemEditor } from "@/components/research/item-editor";
import { type PossibleReader, ReadersForm } from "@/components/research/readers-form";
import { StorageNotice } from "@/components/research/storage-notice";
import { TextLink } from "@/components/text-link";
import { requireStaff } from "@/lib/auth/session";
import { listInvestors } from "@/lib/investors/list";
import { hasPdfPassword } from "@/lib/pdf-copies/staff";
import { type Area, areas, readingPath } from "@/lib/research/area";
import { hasDamagedText, readStored } from "@/lib/research/draft";
import { warnFromBytes } from "@/lib/research/pdf-rules";
import { findItem, findPdf, storageUsed, usedCategories } from "@/lib/research/read";

async function possibleReaders(): Promise<PossibleReader[]> {
  return (await listInvestors()).map(({ id, name, email, phone, disabled, temporaryPassword }) => ({
    id,
    name,
    contact: email ?? phone ?? "",
    note: disabled
      ? "account disabled"
      : temporaryPassword
        ? "still on a temporary password"
        : undefined,
  }));
}

type Props = { area: Area; params: Promise<{ id: string }> };

export async function EditItemScreen({ area, params }: Props) {
  const { home, owner, shell, title } = areas[area];
  await requireStaff(owner);
  const id = z.uuid().safeParse((await params).id);
  const found = id.success ? await findItem(area, id.data) : null;
  if (!found) notFound();

  const item = readStored(found.content);
  const [pdf, categories, used, people, hasPassword] = await Promise.all([
    findPdf(found.id, item.fileId),
    usedCategories(area),
    storageUsed(),
    area === "exclusive" ? possibleReaders() : [],
    area === "exclusive" && hasPdfPassword(found.id),
  ]);
  return (
    <StaffShell area={shell} current={owner} logOutTo={owner}>
      <TextLink href={home}>{title}</TextLink>
      <div className="mt-4 mb-6 space-y-6">
        <PageHeading title={`Edit: ${found.title}`} />
        {used !== null && used > warnFromBytes ? <StorageNotice used={used} /> : null}
      </div>
      {area === "exclusive" ? (
        <div className="mb-10">
          <ReadersForm id={found.id} readers={found.readers} people={people} />
        </div>
      ) : null}
      <ItemEditor
        area={area}
        id={found.id}
        kind={found.kind}
        isDamaged={hasDamagedText(found.content)}
        path={readingPath(area, found.kind, found.slug)}
        state={found.state}
        version={found.version}
        item={item}
        pdf={pdf}
        hasPdfPassword={hasPassword}
        categories={categories}
      />
    </StaffShell>
  );
}
