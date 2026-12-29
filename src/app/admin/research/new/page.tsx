import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { AddItemForm } from "@/components/research/add-item-form";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add research", robots: { index: false } };

type Props = { searchParams: Promise<{ kind?: string | string[] }> };

export default async function NewItemPage({ searchParams }: Props) {
  await requireOwner("/admin");
  const isArticle = (await searchParams).kind === "article";
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin/research">Public research</TextLink>
      <div className="mt-4">
        <PageHeading title={isArticle ? "Add an article" : "Add a PDF"}>
          <p>
            It is for everyone to read, once you publish it. You add{" "}
            {isArticle ? "the text" : "the file"} and the rest on the next screen.
          </p>
        </PageHeading>
      </div>
      <div className="mt-10">
        <AddItemForm kind={isArticle ? "article" : "document"} />
      </div>
    </PrivateShell>
  );
}
