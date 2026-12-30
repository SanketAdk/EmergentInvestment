import { PageHeading } from "@/components/page-heading";
import { ResearchList } from "@/components/research-list";
import type { ItemKind } from "@/lib/research/kinds";
import { listLiveItems } from "@/lib/research/live";
import { MemosBelow, MemosBeside } from "./memos";

/** /insights and /documents: the years on the left, and every item by year beside them. */
export async function PublicListPage({ kind, title }: { kind: ItemKind; title: string }) {
  const items = await listLiveItems(kind);
  return (
    <div className="mx-auto max-w-page px-gutter py-section">
      <PageHeading title={title} />
      <div className={items.length > 0 ? "mt-12 gap-16 lg:mt-16 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]" : "mt-16"}>
        <MemosBeside items={items} />
        <div className="space-y-12">
          <MemosBelow items={items} />
          <ResearchList items={items} />
        </div>
      </div>
    </div>
  );
}
