import type { MetadataRoute } from "next";
import { listLivePages } from "@/lib/pages/live";
import { kinds } from "@/lib/research/kinds";
import { listLiveItems } from "@/lib/research/live";
import { site } from "@/lib/site";

// Never stored, so that an item made exclusive leaves it at once.
export const dynamic = "force-dynamic";

/** What a visitor may open, read as a visitor. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pages, articles, documents] = await Promise.all([
    listLivePages(),
    listLiveItems("article"),
    listLiveItems("document"),
  ]);
  return [
    ...pages.map(({ path, publishedAt }) => ({
      url: `${site.url}${path === "/" ? "" : path}`,
      lastModified: publishedAt ?? undefined,
    })),
    ...Object.values(kinds).map(({ list }) => ({ url: `${site.url}${list}` })),
    ...[...articles, ...documents].map(({ href }) => ({ url: `${site.url}${href}` })),
  ];
}
