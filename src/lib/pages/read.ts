import "server-only";
import { z } from "zod";
import { dateAndTime } from "@/lib/dates";
import { userClient } from "@/lib/supabase/user-client";
import { type PageState, pageState } from "./state";

/* Pages with their drafts, read as the signed-in owner, so the database checks again. */

const page = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  status: z.string(),
  hidden: z.boolean(),
  published_at: z.string().nullable(),
});
const latest = z.object({ id: z.string(), saved_at: z.string(), published_at: z.string().nullable() });
const listRow = page.extend({
  revisions: z.array(latest.extend({ title: z.string().nullable() })).max(1),
});
const fullRow = page.extend({ revisions: z.array(latest.extend({ content: z.unknown() })).max(1) });

const pageColumns = "id, slug, title, status, hidden, published_at";
const newestFirst = { referencedTable: "revisions", ascending: false } as const;
const onlyOne = { referencedTable: "revisions" } as const;

export type ListedPage = {
  id: string;
  slug: string;
  /** As in the latest draft. */
  title: string;
  state: PageState;
  savedAt: string;
};

const savedText = (time: string | undefined) => (time ? dateAndTime.format(new Date(time)) : "");

export async function listPages(): Promise<ListedPage[]> {
  const { data, error } = await (await userClient())
    .from("pages")
    .select(`${pageColumns}, revisions(id, saved_at, published_at, title:content->>title)`)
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
        slug: row.slug,
        title: newest?.title ?? row.title,
        state: pageState({ ...row, latestIsPublished: Boolean(newest?.published_at) }),
        savedAt: savedText(newest?.saved_at),
      };
    })
    .sort(
      (a, b) =>
        Number(b.slug === "home") - Number(a.slug === "home") || a.title.localeCompare(b.title),
    );
}

export type StoredPage = {
  id: string;
  slug: string;
  title: string;
  state: PageState;
  publishedAt: string | null;
  /** The latest saved version. `content` has not been checked. */
  version: { id: string; savedAt: string };
  content: unknown;
};

export type SavedVersion = {
  id: string;
  savedAt: string;
  /** Empty when that account no longer exists. */
  savedBy: string;
  publishedAt: string;
};

const versionRow = z.object({
  id: z.string(),
  saved_at: z.string(),
  published_at: z.string().nullable(),
  profiles: z.object({ full_name: z.string() }).nullable(),
});

/** Newest first. */
export async function listVersions(pageId: string): Promise<SavedVersion[]> {
  const { data, error } = await (await userClient())
    .from("revisions")
    .select("id, saved_at, published_at, profiles(full_name)")
    .eq("page_id", pageId)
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

/** One saved version of this page. Its content has not been checked. */
export async function findVersion(
  pageId: string,
  versionId: string,
): Promise<{ savedAt: string; content: unknown } | null> {
  const { data, error } = await (await userClient())
    .from("revisions")
    .select("saved_at, content")
    .eq("page_id", pageId)
    .eq("id", versionId)
    .maybeSingle();
  if (error) throw error;
  return data && { savedAt: savedText(data.saved_at), content: data.content };
}

export async function findPage(id: string): Promise<StoredPage | null> {
  const { data, error } = await (await userClient())
    .from("pages")
    .select(`${pageColumns}, revisions(id, saved_at, published_at, content)`)
    .eq("id", id)
    .order("number", newestFirst)
    .limit(1, onlyOne)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = fullRow.parse(data);
  const newest = row.revisions[0];
  if (!newest) throw new Error("A page has no saved version.");
  const title = z.object({ title: z.string() }).safeParse(newest.content);
  return {
    id: row.id,
    slug: row.slug,
    title: title.success ? title.data.title : row.title,
    state: pageState({ ...row, latestIsPublished: newest.published_at !== null }),
    publishedAt: row.published_at,
    version: { id: newest.id, savedAt: savedText(newest.saved_at) },
    content: newest.content,
  };
}
