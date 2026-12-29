import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { homeSlug, slugFromPath } from "@/lib/pages/address";
import { publishedMark } from "@/lib/pages/commands";
import { type LivePage, readLivePage } from "@/lib/pages/live";
import { PageSections } from "@/sections/display";

type Props = { params: Promise<{ path?: string[] }> };

/**
 * Every page made in the CMS, the home page included. None is made at build
 * time, so the build needs no database. Each is made on its first visit, then
 * stored until publishing refreshes it.
 */
export function generateStaticParams(): { path: string[] }[] {
  return [];
}

async function findPage(params: Props["params"]): Promise<{ slug: string; page: LivePage }> {
  const slug = slugFromPath((await params).path);
  const page = slug ? await readLivePage(slug) : null;
  if (!slug || !page) notFound();
  return { slug, page };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, page } = await findPage(params);
  const metadata: Metadata = {};
  // After publishing, the owner's browser looks for this to see that the site is up to date.
  if (page.publishedAt) metadata.other = { [publishedMark]: page.publishedAt };
  // Without a title of its own, the home page shows only the company's name.
  if (page.searchTitle) metadata.title = page.searchTitle;
  else if (slug !== homeSlug) metadata.title = page.title;
  if (page.searchDescription) metadata.description = page.searchDescription;
  return metadata;
}

export default async function CmsPage({ params }: Props) {
  const { page } = await findPage(params);
  return <PageSections title={page.title} sections={page.sections} images={page.images} />;
}
