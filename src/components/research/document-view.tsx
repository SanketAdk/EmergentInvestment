import { ContentImage, type ImageSources } from "@/components/content-image";
import { PageHeading } from "@/components/page-heading";
import { PdfLink } from "@/components/pdf-link";
import { formatFullDate } from "@/lib/research-list";
import type { ImageUse } from "@/lib/rich-text/schema";

type Props = {
  title: string;
  date: string;
  summary: string;
  category: string;
  tags: readonly string[];
  titleNe: string;
  summaryNe: string;
  cover: ImageUse | null;
  images: ImageSources;
  /** Missing in the preview of a draft without a PDF. */
  pdfHref?: string;
};

/** The page of one PDF, for visitors and for the owner's preview. */
export function DocumentView(item: Props) {
  const about = [item.category, ...item.tags].filter(Boolean);
  return (
    <article className="mx-auto max-w-page px-gutter py-section">
      <PageHeading title={item.title}>
        {item.date ? (
          <p className="text-body text-muted">
            <time dateTime={item.date}>{formatFullDate(item.date)}</time>
          </p>
        ) : null}
      </PageHeading>
      <div className="mt-12 grid gap-12 md:grid-cols-[minmax(0,65ch)_minmax(0,1fr)] md:gap-16">
        <div className="space-y-10">
          <p className="whitespace-pre-line wrap-break-word">{item.summary}</p>
          {item.pdfHref ? (
            <PdfLink href={item.pdfHref} title={item.title} label="Download the PDF" />
          ) : null}
          {item.titleNe || item.summaryNe ? (
            <section lang="ne" className="space-y-4 border-t-2 border-ink pt-8">
              {item.titleNe ? (
                <h2 className="text-title font-bold wrap-break-word">{item.titleNe}</h2>
              ) : null}
              {item.summaryNe ? (
                <p className="whitespace-pre-line wrap-break-word">{item.summaryNe}</p>
              ) : null}
            </section>
          ) : null}
          {about.length > 0 ? (
            <p className="border-t border-line pt-4 text-small text-muted wrap-break-word">
              {about.join(" · ")}
            </p>
          ) : null}
        </div>
        {item.cover ? (
          <div>
            <ContentImage image={item.cover} sources={item.images} />
          </div>
        ) : null}
      </div>
    </article>
  );
}
