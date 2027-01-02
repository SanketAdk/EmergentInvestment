import "server-only";
import { cache } from "react";
import { privateFile } from "@/lib/images/private-file";
import { copyNote } from "@/lib/pdf-copies/problems";
import { allRows } from "@/lib/supabase/all-rows";
import { userClient } from "@/lib/supabase/user-client";
import { portalPath } from "./area";
import { dayInKathmandu } from "./dates";
import { type LiveItem, liveColumns, slugShape, toLiveItem } from "./live";
import type { SearchableItem } from "./search";

/*
 * Research as the signed-in investor may read it: public items, those for all
 * investors, and those opened to this person. The database decides, on every
 * visit. Nothing here filters by reader, so nothing here can get that wrong.
 * Call requireInvestor() first.
 */

const noteFor = (row: { visibility: string; file_path: string | null }) =>
  row.file_path && row.visibility !== "public" ? copyNote : undefined;

export async function listReadableItems(): Promise<SearchableItem[]> {
  const client = await userClient();
  const { data, error } = await allRows((from, to) =>
    client
      .from("publications")
      .select(
        "id, slug, title, summary, category, tags, title_ne, summary_ne, visibility, published_at, file_path",
      )
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    date: dayInKathmandu(row.published_at ?? undefined),
    summary: row.summary ?? "",
    category: row.category ?? "",
    tags: row.tags,
    titleNe: row.title_ne ?? "",
    summaryNe: row.summary_ne ?? "",
    about: [row.category, row.visibility === "public" ? "Public" : "For investors only"]
      .filter(Boolean)
      .join(", "),
    href: portalPath(row.slug),
    pdfHref: row.file_path ? privateFile(row.id) : undefined,
    pdfNote: noteFor(row),
  }));
}

/** Null for an item that is not theirs, exactly as for one that never existed. */
export const readReadableItem = cache(async (slug: string): Promise<(LiveItem & { pdfNote?: string }) | null> => {
  if (!slugShape.safeParse(slug).success) return null;
  const client = await userClient();
  const { data, error } = await client
    .from("publications")
    .select(`${liveColumns}, visibility`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const item = await toLiveItem(data, async (ids) => {
    const found = await client.from("media").select("id, width, height").in("id", ids);
    if (found.error) throw found.error;
    return found.data;
  });
  return { ...item, pdfNote: noteFor(data) };
});
