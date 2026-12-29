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
  "insights",
  "documents",
  "api",
  "dev",
] as const;

const slugShape = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Where the page is on the site. */
export function pathOf(slug: string): string {
  return slug === homeSlug ? "/" : `/${slug}`;
}

/** What the owner typed, as it is stored: "/About-Us/" becomes "about-us". */
export function tidyAddress(typed: string): string {
  return typed.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
}

/** An address made from a title: "Our Café & Team" becomes "our-cafe-team". */
export function suggestAddress(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

/** What is wrong with an address for the owner to read, or null. */
export function addressProblem(slug: string): string | null {
  if (!slug) return "Enter an address.";
  if (slug.length > 80) return "This is too long. Use at most 80 characters.";
  if (!slugShape.test(slug)) {
    return "Use only the letters a to z, digits, and single hyphens between words, such as about-us.";
  }
  if (slug === homeSlug || reservedAddresses.some((address) => address === slug)) {
    return "The site itself uses this address. Choose another.";
  }
  return null;
}

/** The stored name of the page at this address, or null if there cannot be one. */
export function slugFromPath(path: readonly string[] | undefined): string | null {
  if (!path || path.length === 0) return homeSlug;
  const [slug, ...rest] = path;
  if (!slug || rest.length > 0 || slug === homeSlug) return null;
  if (slug.length > 80 || !slugShape.test(slug)) return null;
  return reservedAddresses.some((address) => address === slug) ? null : slug;
}
