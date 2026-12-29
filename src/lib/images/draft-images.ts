import "server-only";
import type { ImageSources } from "@/components/content-image";
import { userClient } from "@/lib/supabase/user-client";
import { type Section, sectionImages } from "@/sections/registry";
import { privateFile } from "./private-file";

/** For the owner's preview: the private files, through /files. */
export const draftImages = (sections: readonly Section[]): Promise<ImageSources> =>
  privateImages(sections.flatMap(sectionImages));

/** As the signed-in owner. */
export async function privateImages(all: readonly string[]): Promise<ImageSources> {
  const ids = [...new Set(all)];
  if (ids.length === 0) return {};
  const { data, error } = await (await userClient())
    .from("media")
    .select("id, width, height")
    .in("id", ids);
  if (error) throw error;
  return Object.fromEntries(
    data.map(({ id, width, height }) => [id, { src: privateFile(id), width, height }]),
  );
}
