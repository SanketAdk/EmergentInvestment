import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { readSections, type Section, sectionImages } from "@/sections/registry";

/*
 * Every image is private. While a page on the site shows it, there is also a
 * public copy of its file, under the same name. `visibility` says whether.
 */

type Client = Awaited<ReturnType<typeof userClient>>;

/** What visitors see. The images of a hidden section stay private. */
const shownImages = (sections: readonly Section[]) =>
  sections.filter(({ hidden }) => !hidden).flatMap(sectionImages);

/**
 * Makes the public copies, before the page itself changes. "missing" means that
 * an image of the page no longer exists. Doing it twice does no harm.
 */
export async function makePublic(
  sections: readonly Section[],
): Promise<"done" | "missing" | "failed"> {
  return makeImagesPublic(shownImages(sections));
}

export async function makeImagesPublic(
  all: readonly string[],
): Promise<"done" | "missing" | "failed"> {
  const ids = [...new Set(all)];
  if (ids.length === 0) return "done";
  try {
    const client = await userClient();
    const { data, error } = await client.from("media").select("id, path").in("id", ids);
    if (error) throw error;
    if (data.length < ids.length) return "missing";
    // The mark first. The database refuses it for an image of exclusive research,
    // and the clean-up finds a copy by its mark, so none is ever left unseen.
    const marked = await client.from("media").update({ visibility: "public" }).in("id", ids);
    if (marked.error) throw marked.error;
    for (const { path } of data) await copy(client, path);
    return "done";
  } catch (error) {
    console.error("Images were not made public:", safeReason(error));
    return "failed";
  }
}

async function copy(client: Client, path: string): Promise<void> {
  const { error } = await client.storage
    .from("private-files")
    .copy(path, path, { destinationBucket: "public-images" });
  if (!error) return;
  // A file never changes, so a copy that is already there is the right one.
  const there = await client.storage.from("public-images").exists(path);
  if (!there.data) throw error;
}

/** As makePublic, for the sections that a live page holds now. */
export async function makePageImagesPublic(
  pageId: string,
): Promise<"done" | "missing" | "failed"> {
  const { data, error } = await (await userClient())
    .from("pages")
    .select("sections")
    .eq("id", pageId)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error("The images of a page were not read:", safeReason(error));
    return "failed";
  }
  return makePublic(
    readSections(data.sections).flatMap((result) => ("section" in result ? [result.section] : [])),
  );
}

/** Answers what went wrong, or null once the file is gone. */
async function removeCopy(client: Client, path: string): Promise<unknown> {
  const files = client.storage.from("public-images");
  const { data, error } = await files.remove([path]);
  if (error) return error;
  // An empty answer is no error: the file was gone already, or removing it was refused.
  if (data.length === 0 && (await files.exists(path)).data) return new Error("Refused");
  return null;
}

/** Answers whether the site shows an image now. It looks at every live page. */
async function readUsed(client: Client): Promise<(id: string) => boolean> {
  const pages = await client
    .from("pages")
    .select("sections")
    .eq("status", "published")
    .eq("hidden", false);
  if (pages.error) throw pages.error;
  const settings = await client.from("site_settings").select("value");
  if (settings.error) throw settings.error;

  const used = new Set<string>();
  // Where it is not clear which images are used, every id in the text counts.
  let unclear = JSON.stringify(settings.data);
  for (const { sections } of pages.data) {
    for (const result of readSections(sections)) {
      if ("section" in result) for (const id of shownImages([result.section])) used.add(id);
      else unclear += JSON.stringify(sections);
    }
  }
  return (id) => used.has(id) || unclear.includes(id);
}

/**
 * Removes each public copy that nothing on the site uses. It looks at every live
 * page, not only the one that changed. False when something could not be removed:
 * the next call tries again.
 *
 * Research never needs a public copy: its images open through /files.
 */
export async function removeUnusedCopies(): Promise<boolean> {
  try {
    const client = await userClient();
    const { data: images, error } = await client
      .from("media")
      .select("id, path")
      .eq("visibility", "public");
    if (error) throw error;
    if (images.length === 0) return true;

    const isUsed = await readUsed(client);
    const removed: string[] = [];
    let complete = true;
    for (const { id, path } of images) {
      if (isUsed(id)) continue;
      // The file first. If the mark then fails, the next call does both again.
      const problem =
        (await removeCopy(client, path)) ??
        (await client.from("media").update({ visibility: "private" }).eq("id", id)).error;
      if (problem) {
        console.error("A public copy was not removed:", safeReason(problem));
        complete = false;
      } else removed.push(id);
    }
    if (removed.length > 0) {
      // Somebody else may have published a page with one of them in the meantime.
      // Whoever publishes also makes the copies again afterwards, so one of the two sees it.
      const isUsedNow = await readUsed(client);
      await makeImagesPublic(removed.filter(isUsedNow));
    }
    return complete;
  } catch (error) {
    console.error("Public copies were not checked:", safeReason(error));
    return false;
  }
}
