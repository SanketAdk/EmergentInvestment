import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Notice } from "@/components/notice";
import { PrivateShell, portalMenu } from "@/components/private-shell";
import { portalList, ReadingView } from "@/components/research/reading-view";
import { requireInvestor } from "@/lib/auth/session";
import { copyProblems, isCopyProblem } from "@/lib/pdf-copies/problems";
import { readReadableItem } from "@/lib/research/portal";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ copy?: string | string[] }>;
};

/** Checked here too: the title in the browser tab is part of what is private. */
async function find(params: Props["params"]) {
  await requireInvestor();
  const item = await readReadableItem((await params).slug);
  if (!item) notFound();
  return item;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params)).title, robots: { index: false, follow: false } };
}

/** The same page as for visitors, but never with links to share it. */
export default async function PortalItemPage({ params, searchParams }: Props) {
  const item = await find(params);
  // From /files/[id], when there is no file to send.
  const { copy } = await searchParams;
  return (
    <PrivateShell area="Investor portal" menu={portalMenu} current="/portal" logOutTo="/login">
      {isCopyProblem(copy) ? (
        <div className="mb-10">
          <Notice tone="error" title="The PDF was not downloaded.">
            <p>{copyProblems[copy]}</p>
          </Notice>
        </div>
      ) : null}
      <ReadingView {...item} list={portalList} />
    </PrivateShell>
  );
}
