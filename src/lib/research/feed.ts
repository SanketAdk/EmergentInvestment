import type { ResearchItem } from "@/lib/research-list";
import { site } from "@/lib/site";

export const feedAddress = "/feed.xml";
const newest = 50;

/** Also leaves out the characters that no XML document may hold. */
const xml = (text: string) =>
  text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** An RSS feed of the newest public items: titles, dates and summaries only. */
export function rssFeed(items: readonly ResearchItem[]): string {
  const entries = [...items]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, newest)
    .map(({ title, summary, date, href }) => {
      const address = xml(`${site.url}${href}`);
      return `<item><title>${xml(title)}</title><link>${address}</link><guid>${address}</guid><pubDate>${new Date(
        `${date}T00:00:00+05:45`,
      ).toUTCString()}</pubDate><description>${xml(summary)}</description></item>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(site.name)}</title><link>${site.url}</link><description>Public research from ${xml(site.name)}.</description><language>en</language><atom:link href="${site.url}${feedAddress}" rel="self" type="application/rss+xml"/>${entries.join("")}</channel></rss>
`;
}
