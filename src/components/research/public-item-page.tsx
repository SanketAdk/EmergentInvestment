import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ItemKind, itemPath, kinds } from "@/lib/research/kinds";
import { listMemos, readLiveItem } from "@/lib/research/live";
import { site } from "@/lib/site";
import { StructuredData } from "@/components/structured-data";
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
    alternates: { canonical: `${site.url}${itemPath(props.kind, props.slug)}` },
    // What other sites show when someone shares the page.
    openGraph: { type: "article", siteName: site.name, title, description, publishedTime: date },
  };
}

export async function PublicItemPage(props: Props) {
  const [item, memos] = await Promise.all([find(props), listMemos(props.kind)]);
  const { list, all } = kinds[props.kind];
  const address = `${site.url}${itemPath(props.kind, props.slug)}`;
  return (
    <div className="mx-auto max-w-page px-gutter py-section">
      <StructuredData
        data={{
          "@type": props.kind === "article" ? "Article" : "Report",
          headline: item.title,
          description: item.summary || undefined,
          datePublished: item.date,
          url: address,
          author: { "@type": "Organization", name: site.name, url: site.url },
          publisher: { "@type": "Organization", name: site.name, url: site.url },
        }}
      />
      <ReadingView
        {...item}
        list={{ href: list, label: all }}
        shareAddress={address}
        memos={{ items: memos, current: itemPath(props.kind, props.slug) }}
      />
    </div>
  );
}
