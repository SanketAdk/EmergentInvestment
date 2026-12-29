import { FileText } from "lucide-react";
import Link from "next/link";
import {
  formatFullDate,
  groupByYear,
  type ResearchItem,
} from "@/lib/research-list";

type Props = { items: readonly ResearchItem[]; emptyText?: string };

export function ResearchList({
  items,
  emptyText = "Nothing has been published yet.",
}: Props) {
  if (items.length === 0) return <p className="text-muted">{emptyText}</p>;

  return (
    <div className="space-y-16">
      {groupByYear(items).map(({ year, items: inYear }) => (
        <section
          key={year}
          className="border-t-2 border-ink pt-6 md:grid md:grid-cols-[12rem_1fr] md:gap-8"
        >
          <h2 className="text-heading font-extrabold">{year}</h2>
          <ul className="mt-6 divide-y divide-line md:mt-0">
            {inYear.map((item) => (
              <li key={item.id} className="py-8 first:pt-2">
                <h3
                  lang={item.lang}
                  className="text-title font-bold wrap-break-word"
                >
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </h3>
                <p className="mt-2 text-small text-muted">
                  <time dateTime={item.date}>{formatFullDate(item.date)}</time>
                </p>
                <p
                  lang={item.lang}
                  className="mt-4 max-w-text wrap-break-word"
                >
                  {item.summary}
                </p>
                {item.pdfHref ? (
                  <a
                    href={item.pdfHref}
                    className="mt-4 inline-flex items-center gap-2 py-1 font-bold underline decoration-2 underline-offset-4 hover:decoration-4"
                  >
                    <FileText aria-hidden="true" className="size-5 shrink-0" />
                    <span>
                      PDF<span className="sr-only">: {item.title}</span>
                    </span>
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
