import { z } from "zod";
import type { ResearchItem } from "@/lib/research-list";

export type SearchableItem = ResearchItem & {
  category: string;
  tags: readonly string[];
  titleNe: string;
  summaryNe: string;
};

const typed = (most: number) =>
  z.string().catch("").transform((text) => text.trim().slice(0, most));

/** From the address. Anything odd counts as nothing typed. */
export const searchShape = z.object({ q: typed(200), category: typed(60) });
export type Search = z.output<typeof searchShape>;

const plain = (text: string) => text.normalize("NFC").toLowerCase();

/**
 * Items that have every typed word somewhere in the title, summary, category or
 * tags. It only narrows a list that the database has already limited to what
 * this reader may see.
 */
export function searchItems<Item extends SearchableItem>(
  items: readonly Item[],
  { q, category }: Search,
): Item[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    const text = plain(
      [item.title, item.summary, item.category, ...item.tags, item.titleNe, item.summaryNe].join("\n"),
    );
    return words.every((word) => text.includes(word));
  });
}

export const categoriesOf = (items: readonly SearchableItem[]): string[] =>
  [...new Set(items.map(({ category }) => category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
