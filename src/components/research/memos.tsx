import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatFullDate, groupByYear } from "@/lib/research-list";
import type { Memo } from "@/lib/research/live";

type Props = {
  items: readonly Memo[];
  /** The address of the article that is open. Its year starts open too. */
  current?: string;
};

const arrow = "size-4 shrink-0 transition-transform motion-reduce:transition-none";
const noMarker = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

/**
 * One row for each year, newest first. <details> opens by keyboard, and works
 * without JavaScript. It holds titles and dates only, never a summary or a text.
 */
function Years({ items, current }: Props) {
  const years = groupByYear(items);
  const opened = years.find(({ items: memos }) => memos.some(({ href }) => href === current)) ?? years[0];
  return (
    <ul className="border-t border-line">
      {years.map((group) => (
        <li key={group.year} className="border-b border-line">
          <details open={group === opened} className="group/year">
            <summary className={`${noMarker} flex min-h-11 items-center gap-2 font-bold`}>
              <ChevronRight aria-hidden="true" className={`${arrow} group-open/year:rotate-90`} />
              {group.year}
              <span className="ml-auto font-normal text-muted">
                {group.items.length}
                <span className="sr-only">{group.items.length === 1 ? " memo" : " memos"}</span>
              </span>
            </summary>
            {/* A year may hold hundreds. */}
            <ul className="max-h-[60vh] space-y-1 overflow-y-auto pb-4">
              {group.items.map(({ id, title, date, href }) => (
                <li key={id}>
                  <Link
                    href={href}
                    // Otherwise the browser would ask for hundreds of pages at once.
                    prefetch={false}
                    aria-current={href === current ? "page" : undefined}
                    className={`block border-l-4 py-1.5 pr-1 pl-3 underline-offset-4 hover:underline ${
                      href === current ? "border-ink font-bold" : "border-transparent"
                    }`}
                  >
                    <span className="block wrap-anywhere">{title}</span>
                    <time dateTime={date} className="block font-normal text-muted">
                      {formatFullDate(date)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}

/** Beside the text, on a wide screen. */
export function MemosBeside(props: Props) {
  if (props.items.length === 0) return null;
  return (
    <nav aria-label="Memos by year" className="hidden text-small lg:block">
      <h2 className="mb-3 text-title font-bold">Memos</h2>
      <Years {...props} />
    </nav>
  );
}

/** One closed row, on a narrow screen. */
export function MemosBelow(props: Props) {
  if (props.items.length === 0) return null;
  return (
    <nav aria-label="Memos by year" className="text-small lg:hidden">
      <details className="group/memos border-y-2 border-ink">
        <summary className={`${noMarker} flex min-h-12 items-center gap-2 text-body font-bold`}>
          <ChevronRight aria-hidden="true" className={`${arrow} group-open/memos:rotate-90`} />
          Memos by year
        </summary>
        <div className="pb-4">
          <Years {...props} />
        </div>
      </details>
    </nav>
  );
}
