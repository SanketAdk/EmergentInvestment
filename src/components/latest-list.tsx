"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ItemKind } from "@/lib/research/kinds";
import { formatFullDate, type ResearchItem } from "@/lib/research-list";
import { PdfLink } from "./pdf-link";

type Props = { kind: ItemKind; count: number; underHeading: boolean };

/**
 * The newest public items, fetched on every visit. The page around it is stored,
 * so it must never hold a title. If this fails, the link to the full list, which
 * is in the page, is still there.
 */
export function LatestList({ kind, count, underHeading }: Props) {
  const [items, setItems] = useState<ResearchItem[] | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/latest.json?kind=${kind}&count=${count}`, { cache: "no-store", signal: stop.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as ResearchItem[]) : []))
      .then(setItems)
      .catch(() => {});
    return () => stop.abort();
  }, [kind, count]);

  const Title = underHeading ? "h3" : "h2";
  return (
    <ul className="min-h-40 divide-y divide-line border-t-2 border-ink">
      {items?.map(({ id, title, date, summary, href, pdfHref }) => (
        <li key={id} className="py-8">
          <Title className="text-title font-bold wrap-break-word">
            {href ? (
              <Link href={href} prefetch={false} className="underline-offset-4 hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </Title>
          <p className="mt-2 text-small text-muted">
            <time dateTime={date}>{formatFullDate(date)}</time>
          </p>
          <p className="mt-4 max-w-text wrap-break-word">{summary}</p>
          {pdfHref ? (
            <p className="mt-4">
              <PdfLink href={pdfHref} title={title} />
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
