import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { ImageSources } from "@/components/content-image";
import { privateFile } from "@/lib/images/private-file";
import { type ImageUse, imageUse } from "@/lib/rich-text/schema";
import type { ResearchItem } from "@/lib/research-list";
import { unavailable, visitorClient } from "@/lib/supabase/visitor-client";
import { dayInKathmandu } from "./dates";

/*
 * Public research, read as a visitor. The database leaves out drafts, exclusive
 * items and future dates. The pages that show this are made on every visit and
 * never stored, so a change is seen at once and nothing old is left behind.
 */

export const documentPath = (slug: string) => `/documents/${slug}`;

const documents = { kind: "document", visibility: "public" } as const;

export async function listLiveDocuments(): Promise<ResearchItem[]> {
  const { data, error } = await visitorClient()
    .from("publications")
    .select("id, slug, title, summary, published_at")
    .match(documents)
    .order("published_at", { ascending: false });
  if (error) unavailable(error);
  return (data ?? []).map(({ id, slug, title, summary, published_at }) => ({
    id,
    title,
    date: dayInKathmandu(published_at ?? undefined),
    summary: summary ?? "",
    href: documentPath(slug),
    pdfHref: privateFile(id),
  }));
}

export type LiveDocument = {
  id: string;
  title: string;
  date: string;
  summary: string;
  category: string;
  tags: string[];
  titleNe: string;
  summaryNe: string;
  cover: ImageUse | null;
  images: ImageSources;
};

const slugShape = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Null means that there is no such item. It throws when the database cannot be read. */
export const readLiveDocument = cache(async (slug: string): Promise<LiveDocument | null> => {
  if (!slugShape.safeParse(slug).success) return null;
  const client = visitorClient();
  const { data, error } = await client
    .from("publications")
    .select("id, title, summary, category, tags, title_ne, summary_ne, cover, published_at")
    .match(documents)
    .eq("slug", slug)
    .maybeSingle();
  if (error) unavailable(error);
  if (!data) return null;

  const cover = imageUse.nullable().catch(null).parse(data.cover);
  const images: Record<string, ImageSources[string]> = {};
  if (cover) {
    const found = await client
      .from("media")
      .select("id, width, height")
      .eq("id", cover.mediaId)
      .maybeSingle();
    if (found.error) unavailable(found.error);
    if (found.data) {
      const { id, width, height } = found.data;
      images[id] = { src: privateFile(id), width, height };
    }
  }
  return {
    id: data.id,
    title: data.title,
    date: dayInKathmandu(data.published_at ?? undefined),
    summary: data.summary ?? "",
    category: data.category ?? "",
    tags: data.tags,
    titleNe: data.title_ne ?? "",
    summaryNe: data.summary_ne ?? "",
    cover,
    images,
  };
});
