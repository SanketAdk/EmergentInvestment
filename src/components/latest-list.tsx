"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ItemKind } from "@/lib/research/kinds";
import { formatFullDate, type ResearchItem } from "@/lib/research-list";
import { PdfLink } from "./pdf-link";

type Props = { kind: ItemKind; count: number; underHeading: boolean };

export function latestMessage(kind: ItemKind, items: readonly unknown[] | "waiting" | "failed"): string {
  const name = kind === "article" ? "insights" : "documents";
  if (items === "waiting") return `Loading the newest ${name}…`;
  if (items === "failed") return `The newest ${name} could not be loaded. Use the link to see all of them.`;
  return `There are no ${name} yet.`;
}

/**
 * The newest public items, fetched on every visit. The page around it is stored,
 * so it must never hold a title. If this fails, the link to the full list, which
 * is in the page, is still there.
 */
export function LatestList({ kind, count, underHeading }: Props) {
  const [items, setItems] = useState<ResearchItem[] | "waiting" | "failed">("waiting");

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/latest.json?kind=${kind}&count=${count}`, { cache: "no-store", signal: stop.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No list");
        setItems((await response.json()) as ResearchItem[]);
      })
      .catch(() => {
        if (!stop.signal.aborted) setItems("failed");
      });
    return () => stop.abort();
  }, [kind, count]);

  const Title = underHeading ? "h3" : "h2";
  if (!Array.isArray(items) || items.length === 0) {
    return (
      // As high as one item, so that the page moves little when the list arrives.
      <p role="status" className="min-h-40 border-t-2 border-ink py-8 text-muted">
        {latestMessage(kind, items)}
      </p>
    );
  }
  return (
    <ul className="min-h-40 divide-y divide-line border-t-2 border-ink">
      {items.map(({ id, title, date, summary, href, pdfHref }) => (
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
