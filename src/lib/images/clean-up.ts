import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { fileName } from "./rules";

type Client = Awaited<ReturnType<typeof userClient>>;

const day = 24 * 60 * 60 * 1000;
/** Long enough for an editor that stays open without saving. */
const unusedAfter = 7 * day;
const unfinishedAfter = day;

/**
 * Removes uploads that no saved version uses, and files whose upload was never
 * finished. If anything cannot be read, nothing is removed.
 */
export async function cleanUpImages(): Promise<void> {
  try {
    const client = await userClient();
    await removeUnusedImages(client);
    await removeUnfinishedFiles(client);
  } catch (error) {
    console.error("Unused images were not cleaned up:", safeReason(error));
  }
}

async function removeUnusedImages(client: Client): Promise<void> {
  const { data: old, error } = await client
    .from("media")
    .select("id, path")
    .eq("visibility", "private")
    .is("publication_id", null)
    .lt("created_at", new Date(Date.now() - unusedAfter).toISOString());
  if (error) throw error;
  const unused = new Map(old.map(({ id, path }) => [id, path]));
  const keepThoseIn = (saved: unknown) => {
    const text = JSON.stringify(saved);
    for (const id of unused.keys()) if (text.includes(id)) unused.delete(id);
  };

  if (unused.size > 0) {
    const settings = await client.from("site_settings").select("value");
    if (settings.error) throw settings.error;
    keepThoseIn(settings.data);
  }
  // Every saved version of every page, a part at a time.
  for (let last = ""; unused.size > 0; ) {
    let query = client.from("revisions").select("id, content").order("id").limit(200);
    if (last) query = query.gt("id", last);
    const versions = await query;
    if (versions.error) throw versions.error;
    if (versions.data.length === 0) break;
    keepThoseIn(versions.data);
    last = versions.data.at(-1)?.id ?? "";
  }

  for (const [id, path] of unused) {
    const removed = await client.storage.from("private-files").remove([path]);
    if (removed.error) throw removed.error;
    const deleted = await client.from("media").delete().eq("id", id);
    if (deleted.error) throw deleted.error;
  }
}

async function removeUnfinishedFiles(client: Client): Promise<void> {
  const files = client.storage.from("private-files");
  const before = Date.now() - unfinishedAfter;
  const size = 100;
  const unfinished: string[] = [];
  for (let offset = 0; ; offset += size) {
    const { data, error } = await files.list("", {
      limit: size,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    // Only names that an image gets. Other kinds of files are not looked at.
    const names = data
      .filter(({ name, created_at }) => {
        const made = Date.parse(created_at ?? "");
        return fileName.test(name) && made < before;
      })
      .map(({ name }) => name);
    if (names.length > 0) {
      const known = await client.from("media").select("path").in("path", names);
      if (known.error) throw known.error;
      const paths = new Set(known.data.map(({ path }) => path));
      unfinished.push(...names.filter((name) => !paths.has(name)));
    }
    if (data.length < size) break;
  }
  if (unfinished.length === 0) return;
  const removed = await files.remove(unfinished);
  if (removed.error) throw removed.error;
}
