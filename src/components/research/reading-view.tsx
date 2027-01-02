import { ContentImage, type ImageSources } from "@/components/content-image";
import { PdfLink } from "@/components/pdf-link";
import { RichText } from "@/components/rich-text";
import { TextLink } from "@/components/text-link";
import { formatFullDate } from "@/lib/research-list";
import type { Memo } from "@/lib/research/live";
import { type ImageUse, isEmptyRichText, type RichTextDoc } from "@/lib/rich-text/schema";
import { MemosBelow, MemosBeside } from "./memos";
import { ShareLinks } from "./share-links";

type Props = {
  title: string;
  date: string;
  summary: string;
  category: string;
  tags: readonly string[];
  titleNe: string;
  summaryNe: string;
  cover: ImageUse | null;
  body: RichTextDoc | null;
  bodyNe: RichTextDoc | null;
  images: ImageSources;
  pdfHref?: string;
  pdfNote?: string;
  /** Back to where the reader came from. */
  list: { href: string; label: string };
  /** The full public address. Only for a public item: an exclusive one is never shared. */
  shareAddress?: string;
  /** The other public items, and the address of this one. Never given in the portal. */
  memos?: { items: readonly Memo[]; current: string };
};

/** For an investor, in the portal. */
export const portalList = { href: "/portal", label: "All research" };

/**
 * The page of one article or PDF, for visitors, investors and the owner's preview.
 * On a wide screen it has three columns, and on a phone one, in the same order.
 */
export function ReadingView(item: Props) {
  const hasNepali = Boolean(
    item.titleNe || item.summaryNe || (item.bodyNe && !isEmptyRichText(item.bodyNe)),
  );
  return (
    <article className="grid gap-10 lg:grid-cols-[14rem_minmax(0,65ch)_minmax(3rem,1fr)] lg:gap-16">
      <div className="space-y-4 text-small lg:pt-3">
        <div>
          {item.category ? <p className="font-bold wrap-break-word">{item.category}</p> : null}
          {item.date ? (
            <p className="text-muted">
              <time dateTime={item.date}>{formatFullDate(item.date)}</time>
            </p>
          ) : null}
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 lg:flex-col">
          {item.pdfHref ? (
            <li>
              <PdfLink href={item.pdfHref} title={item.title} note={item.pdfNote} />
            </li>
          ) : null}
          {hasNepali ? (
            <li>
              <a href="#nepali" className="inline-block py-1 underline decoration-2 underline-offset-4 hover:decoration-4">
                Read in Nepali
              </a>
            </li>
          ) : null}
          <li>
            <TextLink href={item.list.href} prefetch={false}>
              {item.list.label}
            </TextLink>
          </li>
        </ul>
        {item.memos ? (
          <div className="lg:pt-6">
            <MemosBeside {...item.memos} />
          </div>
        ) : null}
      </div>

      <div className="min-w-0 space-y-10">
        <h1 className="text-heading in-[.compact]:text-display font-extrabold tracking-tight wrap-break-word">{item.title}</h1>
        {item.summary ? (
          <p className="text-lead whitespace-pre-line wrap-break-word">{item.summary}</p>
        ) : null}
        {item.cover ? <ContentImage image={item.cover} sources={item.images} /> : null}
        {item.body ? <RichText doc={item.body} images={item.images} /> : null}
        {hasNepali ? (
          <section
            id="nepali"
            lang="ne"
            aria-label="नेपाली"
            className="space-y-8 border-t-2 border-ink pt-10"
          >
            {item.titleNe ? (
              <h2 className="text-title font-bold wrap-break-word">{item.titleNe}</h2>
            ) : null}
            {item.summaryNe ? (
              <p className="text-lead whitespace-pre-line wrap-break-word">{item.summaryNe}</p>
            ) : null}
            {item.bodyNe ? (
              <RichText
                doc={item.bodyNe}
                images={item.images}
                underHeading={Boolean(item.titleNe)}
              />
            ) : null}
          </section>
        ) : null}
        {item.tags.length > 0 ? (
          <p className="border-t border-line pt-4 text-small text-muted wrap-break-word">
            {item.tags.join(" · ")}
          </p>
        ) : null}
      </div>

      {item.shareAddress ? <ShareLinks address={item.shareAddress} title={item.title} /> : null}
      {item.memos ? <MemosBelow {...item.memos} /> : null}
    </article>
  );
}
