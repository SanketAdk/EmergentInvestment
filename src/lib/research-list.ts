export type ResearchItem = {
  id: string;
  title: string;
  /** Calendar date as YYYY-MM-DD. */
  date: string;
  summary: string;
  href?: string;
  pdfHref?: string;
  /** What a reader has to know before they open it. */
  pdfNote?: string;
  /** Shown after the date, such as the category. */
  about?: string;
  /** Set to "ne" when the title and summary are in Nepali. */
  lang?: "en" | "ne";
};

const fullDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  // The value is a calendar date, so it must not shift with the server's zone.
  timeZone: "UTC",
});

export function formatFullDate(date: string): string {
  return fullDate.format(new Date(`${date}T00:00:00Z`));
}

/** Newest first, in groups by year. */
export function groupByYear<Item extends { date: string }>(items: readonly Item[]) {
  const groups: { year: string; items: Item[] }[] = [];
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  for (const item of sorted) {
    const year = item.date.slice(0, 4);
    const last = groups.at(-1);
    if (last?.year === year) last.items.push(item);
    else groups.push({ year, items: [item] });
  }
  return groups;
}
