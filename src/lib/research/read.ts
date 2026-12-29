import "server-only";
import { z } from "zod";
import { dateAndTime } from "@/lib/dates";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { type Area, areas } from "./area";
import { type ItemKind, isKind } from "./kinds";
import type { PdfFile } from "./pdf-rules";
import type { Readers } from "./readers";
import { type ItemState, itemState } from "./state";

/*
 * Research with its drafts, read as the signed-in owner, so the database checks
 * again. Only what belongs to the area is found: public items in /admin, and
 * exclusive ones in /investors. The others are "not found" there, so that
 * nothing can change them by mistake.
 */

const item = z.object({
  id: z.string(),
  kind: z.string().refine(isKind),
  slug: z.string(),
  title: z.string(),
  status: z.string(),
  visibility: z.string(),
  publication_access: z.array(z.object({ investor_id: z.string() })),
  published_at: z.string().nullable(),
});
const latest = z.object({ id: z.string(), saved_at: z.string(), published_at: z.string().nullable() });
const listRow = item.extend({
  revisions: z
    .array(latest.extend({ title: z.string().nullable(), date: z.string().nullable() }))
    .max(1),
});
const fullRow = item.extend({ revisions: z.array(latest.extend({ content: z.unknown() })).max(1) });

const itemColumns = 
  "id, kind, slug, title, status, visibility, published_at, publication_access(investor_id)";
type ItemRow = z.infer<typeof item>;

const readersOf = (row: ItemRow): Readers => ({
  everyone: row.visibility === "investors",
  investors: row.publication_access.map(({ investor_id }) => investor_id),
});

const newestFirst = { referencedTable: "revisions", ascending: false } as const;
const onlyOne = { referencedTable: "revisions" } as const;

const savedText = (time: string | undefined) => (time ? dateAndTime.format(new Date(time)) : "");

export type ListedItem = {
  id: string;
  kind: ItemKind;
  slug: string;
  /** Title and date as in the latest draft. */
  title: string;
  date: string;
  state: ItemState;
  readers: Readers;
  savedAt: string;
};

/** The newest date first. */
export async function listItems(area: Area): Promise<ListedItem[]> {
  const { data, error } = await (await userClient())
    .from("publications")
    .select(
      `${itemColumns}, revisions(id, saved_at, published_at, title:content->>title, date:content->>date)`,
    )
    .in("visibility", areas[area].visibility)
    .order("number", newestFirst)
    .limit(1, onlyOne);
  if (error) throw error;
  return z
    .array(listRow)
    .parse(data)
    .map((row) => {
      const newest = row.revisions[0];
      return {
        id: row.id,
        kind: row.kind,
        slug: row.slug,
        title: newest?.title ?? row.title,
        date: newest?.date ?? "",
        state: itemState(row, Boolean(newest?.published_at)),
        readers: readersOf(row),
        savedAt: savedText(newest?.saved_at),
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export type StoredItem = {
  id: string;
  kind: ItemKind;
  slug: string;
  title: string;
  state: ItemState;
  readers: Readers;
  /** The latest saved version. `content` has not been checked. */
  version: { id: string; savedAt: string };
  content: unknown;
};

export async function findItem(area: Area, id: string): Promise<StoredItem | null> {
  const { data, error } = await (await userClient())
    .from("publications")
    .select(`${itemColumns}, revisions(id, saved_at, published_at, content)`)
    .eq("id", id)
    .in("visibility", areas[area].visibility)
    .order("number", newestFirst)
    .limit(1, onlyOne)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = fullRow.parse(data);
  const newest = row.revisions[0];
  if (!newest) throw new Error("An item has no saved version.");
  const title = z.object({ title: z.string() }).safeParse(newest.content);
  return {
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    title: title.success ? title.data.title : row.title,
    state: itemState(row, newest.published_at !== null),
    readers: readersOf(row),
    version: { id: newest.id, savedAt: savedText(newest.saved_at) },
    content: newest.content,
  };
}

const versionRow = z.object({
  id: z.string(),
  saved_at: z.string(),
  published_at: z.string().nullable(),
  profiles: z.object({ full_name: z.string() }).nullable(),
});

/** Newest first. The caller has already found the item. */
export async function listVersions(itemId: string) {
  const { data, error } = await (await userClient())
    .from("revisions")
    .select("id, saved_at, published_at, profiles(full_name)")
    .eq("publication_id", itemId)
    .order("number", { ascending: false });
  if (error) throw error;
  return z
    .array(versionRow)
    .parse(data)
    .map((row) => ({
      id: row.id,
      savedAt: savedText(row.saved_at),
      savedBy: row.profiles?.full_name ?? "",
      publishedAt: savedText(row.published_at ?? undefined),
    }));
}

/** One saved version of this item. Its content has not been checked. */
export async function findVersion(
  itemId: string,
  versionId: string,
): Promise<{ savedAt: string; content: unknown } | null> {
  const { data, error } = await (await userClient())
    .from("revisions")
    .select("saved_at, content")
    .eq("publication_id", itemId)
    .eq("id", versionId)
    .maybeSingle();
  if (error) throw error;
  return data && { savedAt: savedText(data.saved_at), content: data.content };
}

/** Null when there is none, when it is gone, or when it belongs to another item. */
export async function findPdf(itemId: string, fileId: string | null): Promise<PdfFile | null> {
  if (!fileId) return null;
  const { data, error } = await (await userClient())
    .from("pdf_files")
    .select("id, name, size_bytes")
    .eq("id", fileId)
    .eq("publication_id", itemId)
    .maybeSingle();
  if (error) throw error;
  return data && { id: data.id, name: data.name, bytes: data.size_bytes };
}

/** Categories used before, so that the owner can choose one again. */
export async function usedCategories(area: Area): Promise<string[]> {
  const { data, error } = await (await userClient())
    .from("publications")
    .select("category")
    .in("visibility", areas[area].visibility)
    .not("category", "is", null);
  if (error) throw error;
  return [...new Set(data.flatMap(({ category }) => (category ? [category] : [])))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/** In bytes, for all files of the site. Null when it cannot be read: no reason to stop work. */
export async function storageUsed(): Promise<number | null> {
  const { data, error } = await (await userClient()).rpc("storage_used");
  if (error) {
    console.error("The space used was not read:", safeReason(error));
    return null;
  }
  return data;
}
