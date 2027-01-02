import Link from "next/link";
import { PdfLink } from "./pdf-link";
import {
  formatFullDate,
  groupByYear,
  type ResearchItem,
} from "@/lib/research-list";

type Props = {
  items: readonly ResearchItem[];
  emptyText?: string;
  /**
   * For the portal. Someone who has just logged in still has the security policy
   * of /login, which blocks images. A full page load brings the right one.
   */
  fullLoad?: boolean;
};

const titleLink = "underline-offset-4 hover:underline";

export function ResearchList({
  items,
  emptyText = "Nothing has been published yet.",
  fullLoad = false,
}: Props) {
  if (items.length === 0) return <p className="text-muted">{emptyText}</p>;

  return (
    <div className="space-y-16">
      {groupByYear(items).map(({ year, items: inYear }) => (
        <section
          key={year}
          className="border-t-2 border-ink pt-6 md:grid md:grid-cols-[12rem_1fr] md:gap-8"
        >
          <h2 className="self-start text-heading font-extrabold">{year}</h2>
          <ul className="mt-6 divide-y divide-line md:mt-0">
            {inYear.map((item) => (
              <li key={item.id} className="py-8 first:pt-2">
                <h3
                  lang={item.lang}
                  className="text-title font-bold wrap-break-word"
                >
                  {item.href && fullLoad ? (
                    <a href={item.href} className={titleLink}>
                      {item.title}
                    </a>
                  ) : item.href ? (
                    <Link
                      href={item.href}
                      prefetch={false}
                      className={titleLink}
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </h3>
                <p className="mt-2 text-small text-muted">
                  <time dateTime={item.date}>{formatFullDate(item.date)}</time>
                  {item.about ? ` · ${item.about}` : null}
                </p>
                <p
                  lang={item.lang}
                  className="mt-4 max-w-text wrap-break-word"
                >
                  {item.summary}
                </p>
                {item.pdfHref ? (
                  <p className="mt-4">
                    <PdfLink href={item.pdfHref} title={item.title} note={item.pdfNote} />
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
