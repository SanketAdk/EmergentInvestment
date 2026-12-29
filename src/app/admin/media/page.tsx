import type { Metadata } from "next";
import { z } from "zod";
import { Button } from "@/components/button";
import { ConfirmDelete } from "@/components/confirm-delete";
import { FormField } from "@/components/form-field";
import { PageHeading } from "@/components/page-heading";
import { PagesOf } from "@/components/pages-of";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { requireOwner } from "@/lib/auth/session";
import { privateFile } from "@/lib/images/private-file";
import { deleteImage } from "@/lib/media/actions";
import { type ImageUsePlace, listImages, searchImages } from "@/lib/media/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Images", robots: { index: false } };

const perPage = 24;
const search = z.object({
  q: z.string().max(200).catch(""),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
type Props = { searchParams: Promise<Record<string, string | string[]>> };

const editors: Record<ImageUsePlace["place"], { label: string; at: (id: string | null) => string }> = {
  page: { label: "Page", at: (id) => `/admin/pages/${id}` },
  public: { label: "Public research", at: (id) => `/admin/research/${id}` },
  exclusive: { label: "Exclusive research", at: (id) => `/investors/research/${id}` },
  settings: { label: "Settings", at: () => "/admin/settings" },
};

export default async function MediaPage({ searchParams }: Props) {
  await requireOwner("/admin");
  const { q, page } = search.parse(await searchParams);
  const found = searchImages(await listImages(), q);
  const shown = found.slice((page - 1) * perPage, page * perPage);
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Images">
          <p>
            Every image of the site, and where it is used. You add and describe images where you use
            them. Only an image that nothing uses can be deleted.
          </p>
        </PageHeading>
      </div>
      <form method="get" role="search" className="mt-10 flex flex-wrap items-end gap-4">
        <FormField
          name="q"
          type="search"
          label="Search descriptions and titles"
          defaultValue={q}
          maxLength={200}
          className="w-full max-w-md"
        />
        <Button type="submit">Search</Button>
      </form>
      {shown.length === 0 ? (
        <p className="mt-10 text-muted">No images were found.</p>
      ) : (
        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ id, alt, width, height, isPublic, uses }) => (
            <li key={id} className="space-y-3 border-2 border-control p-4">
              {/* A private file behind a short link, which next/image has no use for. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={privateFile(id)}
                alt={alt}
                width={width}
                height={height}
                loading="lazy"
                className="h-48 w-full border border-line object-contain"
              />
              <h2 className="font-bold wrap-anywhere">{alt || "Decorative image"}</h2>
              <p className="text-small text-muted">
                {width} × {height}. {isPublic ? "On the public site." : "Private file."}
              </p>
              {uses.length === 0 ? (
                <>
                  <p>Not used.</p>
                  <ConfirmDelete
                    id={id}
                    name={`the image “${alt || "without a description"}”`}
                    question="Delete this image for good?"
                    action={deleteImage}
                  />
                </>
              ) : (
                <ul aria-label="Used in">
                  {uses.map(({ place, id: item, title }) => (
                    <li key={`${place}-${item}`} className="wrap-anywhere">
                      {editors[place].label}:{" "}
                      <TextLink href={editors[place].at(item)}>{title}</TextLink>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <PagesOf
        page={page}
        total={found.length}
        perPage={perPage}
        href={(next) => `/admin/media?${new URLSearchParams({ q, page: String(next) })}`}
      />
    </PrivateShell>
  );
}
