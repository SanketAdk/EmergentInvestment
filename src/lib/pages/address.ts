/** The page shown at /. */
export const homeSlug = "home";

/**
 * Addresses a page may not have, because the site uses them. Keep in step with
 * pages_slug_not_reserved in the database. A unit test compares the two.
 */
export const reservedAddresses = [
  "admin",
  "investors",
  "portal",
  "login",
  "files",
  "research",
  "documents",
  "api",
  "dev",
] as const;

const slugShape = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The stored name of the page at this address, or null if there cannot be one. */
export function slugFromPath(path: readonly string[] | undefined): string | null {
  if (!path || path.length === 0) return homeSlug;
  const [slug, ...rest] = path;
  if (!slug || rest.length > 0 || slug === homeSlug) return null;
  if (slug.length > 80 || !slugShape.test(slug)) return null;
  return reservedAddresses.some((address) => address === slug) ? null : slug;
}
