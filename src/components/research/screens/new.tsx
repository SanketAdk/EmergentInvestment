import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { AddItemForm } from "@/components/research/add-item-form";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { type Area, areas } from "@/lib/research/area";

type Props = { area: Area; searchParams: Promise<{ kind?: string | string[] }> };

export async function NewItemScreen({ area, searchParams }: Props) {
  const { home, newIntro, owner, shell, title } = areas[area];
  await requireOwner(owner);
  const isArticle = (await searchParams).kind === "article";
  return (
    <PrivateShell area={shell} menu={ownerMenu} current={owner} logOutTo={owner}>
      <TextLink href={home}>{title}</TextLink>
      <div className="mt-4">
        <PageHeading title={isArticle ? "Add an article" : "Add a PDF"}>
          <p>
            {newIntro} You add{" "}
            {isArticle ? "the text" : "the file"} and the rest on the next screen.
          </p>
        </PageHeading>
      </div>
      <div className="mt-10">
        <AddItemForm area={area} kind={isArticle ? "article" : "document"} />
      </div>
    </PrivateShell>
  );
}
