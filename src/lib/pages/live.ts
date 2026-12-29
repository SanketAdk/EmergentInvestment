import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import type { ImageSources } from "@/components/content-image";
import type { Database } from "@/lib/database.types";
import { publicImagesAddress } from "@/lib/security-headers";
import { safeReason } from "@/lib/supabase/safe-reason";
import { setting } from "@/lib/supabase/settings";
import { readSections, type Section, sectionImages } from "@/sections/registry";

/*
 * Reads what a visitor may read, as a visitor: no cookies and no secret key. So
 * a page made here and stored for everyone can never hold anything private.
 */

export type LivePage = {
  title: string;
  /** Changes each time the page is published. */
  publishedAt: string | null;
  searchTitle: string | null;
  searchDescription: string | null;
  sections: Section[];
  images: ImageSources;
};

// No cache option on purpose: `no-store` would make every public page dynamic,
// and without an option Next.js 16 does not keep the answer beyond the page.
const withTimeLimit: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(8_000) });

function visitorClient() {
  return createClient<Database>(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    // The visitor is waiting, so say at once that the page is unavailable.
    db: { retry: false },
    global: { fetch: withTimeLimit },
  });
}

/** Never treat a failure as "no such page": that answer would be stored. */
function unavailable(error: unknown): never {
  throw new Error(`A public page could not be read: ${safeReason(error)}`);
}

/** Null means that there is no such page. It throws when the database cannot be read. */
export const readLivePage = cache(async (slug: string): Promise<LivePage | null> => {
  const client = visitorClient();
  const { data: page, error } = await client
    .from("pages")
    .select("title, published_at, search_title, search_description, sections")
    .eq("slug", slug)
    .maybeSingle();
  if (error) unavailable(error);
  if (!page) return null;

  const sections: Section[] = [];
  for (const result of readSections(page.sections)) {
    if ("section" in result) sections.push(result.section);
    else {
      const { position, reason } = result.problem;
      // The page and the place only, never what is in it.
      console.error(`Page "${slug}": section ${position} was left out (${reason}).`);
    }
  }
  return {
    title: page.title,
    publishedAt: page.published_at,
    searchTitle: page.search_title,
    searchDescription: page.search_description,
    sections,
    images: await publicImages(client, sections),
  };
});

async function publicImages(
  client: ReturnType<typeof visitorClient>,
  sections: readonly Section[],
): Promise<ImageSources> {
  const ids = sections.filter(({ hidden }) => !hidden).flatMap(sectionImages);
  if (ids.length === 0) return {};
  const { data, error } = await client
    .from("media")
    .select("id, path, width, height")
    .in("id", [...new Set(ids)]);
  if (error) unavailable(error);
  const address = publicImagesAddress(setting("SUPABASE_URL"));
  return Object.fromEntries(
    (data ?? []).map(({ id, path, width, height }) => [
      id,
      { src: `${address}${path}`, width, height },
    ]),
  );
}
