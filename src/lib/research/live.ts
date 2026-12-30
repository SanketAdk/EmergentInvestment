import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { ImageSources } from "@/components/content-image";
import { privateFile } from "@/lib/images/private-file";
import type { ResearchItem } from "@/lib/research-list";
import { type ImageUse, imageUse, type RichTextDoc, richText } from "@/lib/rich-text/schema";
import { allRows } from "@/lib/supabase/all-rows";
import { unavailable, visitorClient } from "@/lib/supabase/visitor-client";
import { dayInKathmandu } from "./dates";
import { imagesOf } from "./draft";
import { type ItemKind, itemPath } from "./kinds";

/*
 * Public research, read as a visitor. The database leaves out drafts, exclusive
 * items and future dates. The pages that show this are made on every visit and
 * never stored, so a change is seen at once and nothing old is left behind.
 */

export async function listLiveItems(kind: ItemKind, most?: number): Promise<(ResearchItem & { href: string })[]> {
  const read = (from: number, to: number) =>
    visitorClient()
      .from("publications")
      .select("id, slug, title, summary, published_at, file_path")
      .match({ kind, visibility: "public" })
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, to);
  const { data, error } = await (most ? read(0, most - 1) : allRows(read));
  if (error) unavailable(error);
  return (data ?? []).map(({ id, slug, title, summary, published_at, file_path }) => ({
    id,
    title,
    date: dayInKathmandu(published_at ?? undefined),
    summary: summary ?? "",
    href: itemPath(kind, slug),
    pdfHref: file_path ? privateFile(id) : undefined,
  }));
}

/** Only what a list of links needs. */
export type Memo = { id: string; title: string; date: string; href: string };

/** Every public item of a kind, without its summary or text. */
export async function listMemos(kind: ItemKind): Promise<Memo[]> {
  const { data, error } = await allRows((from, to) =>
    visitorClient()
      .from("publications")
      .select("id, slug, title, published_at")
      .match({ kind, visibility: "public" })
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) unavailable(error);
  return (data ?? []).map(({ id, slug, title, published_at }) => ({
    id,
    title,
    date: dayInKathmandu(published_at ?? undefined),
    href: itemPath(kind, slug),
  }));
}

export type LiveItem = {
  id: string;
  title: string;
  date: string;
  summary: string;
  category: string;
  tags: string[];
  titleNe: string;
  summaryNe: string;
  cover: ImageUse | null;
  body: RichTextDoc | null;
  bodyNe: RichTextDoc | null;
  images: ImageSources;
  /** The PDF. It opens for those who may read the item, and for nobody else. */
  pdfHref?: string;
};

export const slugShape = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** The columns that toLiveItem() needs. */
export const liveColumns =
  "id, title, summary, category, tags, title_ne, summary_ne, cover, body, body_ne, published_at, file_path";

type Row = {
  id: string;
  title: string;
  summary: string | null;
  category: string | null;
  tags: string[];
  title_ne: string | null;
  summary_ne: string | null;
  cover: unknown;
  body: unknown;
  body_ne: unknown;
  published_at: string | null;
  file_path: string | null;
};
type FoundImage = { id: string; width: number; height: number };

/** Checks what is stored once more. `findImages` reads them as the same reader. */
export async function toLiveItem(
  row: Row,
  findImages: (ids: string[]) => Promise<FoundImage[]>,
): Promise<LiveItem> {
  const text = (stored: unknown) => {
    const read = richText.nullable().safeParse(stored);
    // By its id only, never its content.
    if (!read.success) console.error(`A text of item ${row.id} is damaged and was left out.`);
    return read.data ?? null;
  };
  const parts = {
    cover: imageUse.nullable().catch(null).parse(row.cover),
    body: text(row.body),
    bodyNe: text(row.body_ne),
  };
  const ids = [...new Set(imagesOf(parts).map(({ mediaId }) => mediaId))];
  const found = ids.length > 0 ? await findImages(ids) : [];
  return {
    ...parts,
    id: row.id,
    title: row.title,
    date: dayInKathmandu(row.published_at ?? undefined),
    summary: row.summary ?? "",
    category: row.category ?? "",
    tags: row.tags,
    titleNe: row.title_ne ?? "",
    summaryNe: row.summary_ne ?? "",
    images: Object.fromEntries(
      found.map(({ id, width, height }) => [id, { src: privateFile(id), width, height }]),
    ),
    pdfHref: row.file_path ? privateFile(row.id) : undefined,
  };
}

/** Null means that there is no such item. It throws when the database cannot be read. */
export const readLiveItem = cache(async (kind: ItemKind, slug: string): Promise<LiveItem | null> => {
  if (!slugShape.safeParse(slug).success) return null;
  const client = visitorClient();
  const { data, error } = await client
    .from("publications")
    .select(liveColumns)
    .match({ kind, visibility: "public" })
    .eq("slug", slug)
    .maybeSingle();
  if (error) unavailable(error);
  if (!data) return null;
  return toLiveItem(data, async (ids) => {
    const found = await client.from("media").select("id, width, height").in("id", ids);
    if (found.error) unavailable(found.error);
    return found.data ?? [];
  });
});
