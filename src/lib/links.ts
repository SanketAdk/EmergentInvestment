import { z } from "zod";

const protocols = new Set(["http:", "https:", "mailto:", "tel:"]);

// Nothing public links to these.
const ownerAreas = new Set(["admin", "investors"]);

/**
 * Whether an address may be used in a link: http, https, mailto, tel, or a page
 * on this site, such as /about. Everything else is refused, javascript: above all.
 */
export function isSafeLink(address: string): boolean {
  // Browsers ignore some of these inside an address, so java\nscript: would run.
  if (!address || /[\s\\]|\p{C}/u.test(address)) return false;
  if (address.startsWith("/")) {
    const site = "https://site.invalid";
    if (!URL.canParse(address, site)) return false;
    const url = new URL(address, site);
    if (url.origin !== site) return false;
    try {
      const first = decodeURIComponent(url.pathname).split("/").find(Boolean) ?? "";
      return !ownerAreas.has(first.toLowerCase());
    } catch {
      return false;
    }
  }
  return URL.canParse(address) && protocols.has(new URL(address).protocol);
}

export const linkHelp =
  "Use a full address such as https://example.com, a page on this site such as /about, or mailto: or tel:.";

export const safeLink = z.string().trim().max(2000).refine(isSafeLink, linkHelp);

/** For a link that may be left empty. */
export const optionalLink = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => value === "" || isSafeLink(value), linkHelp);
