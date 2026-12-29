import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ItemKind, itemPath, kinds } from "@/lib/research/kinds";
import { readLiveItem } from "@/lib/research/live";
import { site } from "@/lib/site";
import { ReadingView } from "./reading-view";

type Props = { kind: ItemKind; slug: string };

/** An exclusive item gets the same answer as an address that never existed. */
async function find({ kind, slug }: Props) {
  const item = await readLiveItem(kind, slug);
  if (!item) notFound();
  return item;
}

export async function publicItemMetadata(props: Props): Promise<Metadata> {
  const { title, summary, date } = await find(props);
  const description = summary.slice(0, 320);
  return {
    title,
    description,
    // What other sites show when someone shares the page.
    openGraph: { type: "article", siteName: site.name, title, description, publishedTime: date },
  };
}

export async function PublicItemPage(props: Props) {
  const item = await find(props);
  const { list, all } = kinds[props.kind];
  return (
    <div className="mx-auto max-w-page px-gutter py-section">
      <ReadingView
        {...item}
        list={{ href: list, label: all }}
        shareAddress={`${site.url}${itemPath(props.kind, props.slug)}`}
      />
    </div>
  );
}
