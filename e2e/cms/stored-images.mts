import { adminClient, lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { change, made, sqlList } from "../made.mts";

/* The images that the browser tests added. */

type Media = { id: string; path: string; visibility: string; width: number; height: number };
export const media = (alt: string) =>
  queryRows<Media>(
    `select id, path, visibility, width, height from public.media where alt = ${lit(alt)}`,
  );

/** The one image with this description. Fails when it is not there. */
export function storedImage(alt: string): Media {
  const [image, ...others] = media(alt);
  if (!image || others.length > 0) throw new Error(`Expected one image described as "${alt}".`);
  return image;
}

/** Deletes the images that these tests described, and no others. */
export async function removeImages(): Promise<void> {
  const mine = `alt in (${sqlList(made().images)})`;
  const paths = queryRows<Media>(`select path from public.media where ${mine}`).map(
    ({ path }) => path,
  );
  if (paths.length > 0) {
    for (const bucket of ["private-files", "public-images"]) {
      await adminClient().storage.from(bucket).remove(paths);
    }
  }
  runSql(`delete from public.media where ${mine};`);
  change({ images: [] });
}
