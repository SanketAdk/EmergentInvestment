import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { pdfPath } from "./pdf-rules";

type Client = Awaited<ReturnType<typeof userClient>>;

const day = 24 * 60 * 60 * 1000;
/** Long enough for an editor that stays open without saving. */
const unusedAfter = 7 * day;
const unfinishedAfter = day;

/**
 * Removes the files of deleted items, uploads that no saved version uses, and
 * files whose upload was never finished. If anything cannot be read, nothing is
 * removed. False when it did not finish: the next call tries again.
 */
export async function cleanUpPdfs(): Promise<boolean> {
  try {
    const client = await userClient();
    await removeFilesOfDeletedItems(client);
    await removeUnused(client);
    await removeUnfinished(client);
    return true;
  } catch (error) {
    console.error("PDFs were not cleaned up:", safeReason(error));
    return false;
  }
}

/** The file first. If the second step fails, the next call does both again. */
async function remove(client: Client, files: readonly { id: string; path: string }[]) {
  if (files.length === 0) return;
  const removed = await client.storage.from("private-pdfs").remove(files.map(({ path }) => path));
  if (removed.error) throw removed.error;
  const deleted = await client
    .from("pdf_files")
    .delete()
    .in("id", files.map(({ id }) => id));
  if (deleted.error) throw deleted.error;
}

async function removeFilesOfDeletedItems(client: Client): Promise<void> {
  const { data, error } = await client
    .from("pdf_files")
    .select("id, path")
    .is("publication_id", null)
    .limit(100);
  if (error) throw error;
  await remove(client, data);
}

async function removeUnused(client: Client): Promise<void> {
  const { data: old, error } = await client
    .from("pdf_files")
    .select("id, path, publication_id")
    .lt("created_at", new Date(Date.now() - unusedAfter).toISOString());
  if (error) throw error;
  const unused = new Map(old.map((file) => [file.id, file]));

  // Every saved version of the items that have such a file, a part at a time.
  const items = [...new Set(old.flatMap((file) => file.publication_id ?? []))];
  for (const item of items) {
    const versions = await client
      .from("revisions")
      .select("fileId:content->>fileId")
      .eq("publication_id", item);
    if (versions.error) throw versions.error;
    for (const { fileId } of versions.data as { fileId: string | null }[]) {
      if (fileId) unused.delete(fileId);
    }
  }
  await remove(client, [...unused.values()]);
}

async function removeUnfinished(client: Client): Promise<void> {
  const files = client.storage.from("private-pdfs");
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
    const names = data
      .filter(({ name, created_at }) => pdfPath.test(name) && Date.parse(created_at ?? "") < before)
      .map(({ name }) => name);
    if (names.length > 0) {
      const known = await client.from("pdf_files").select("path").in("path", names);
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
