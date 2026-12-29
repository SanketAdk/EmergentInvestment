import { TextLink } from "./text-link";

type Props = { page: number; total: number; perPage: number; href: (page: number) => string };

/** Links to the newer and older part of a long list. */
export function PagesOf({ page, total, perPage, href }: Props) {
  const last = Math.max(1, Math.ceil(total / perPage));
  if (last === 1 && page === 1) return null;
  return (
    <nav aria-label="Parts of the list" className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2">
      {page > 1 ? <TextLink href={href(page - 1)}>Newer</TextLink> : null}
      <p>
        Part {page} of {last}
      </p>
      {page < last ? <TextLink href={href(page + 1)}>Older</TextLink> : null}
    </nav>
  );
}
