import { z } from "zod";
import { isSafeLink } from "@/lib/links";

/*
 * The public menu, as it is stored and as the owner's screen sends it. The
 * screen checks with the same rules as the server, before it sends anything.
 */

export const mostLetters = 40;
export const mostItems = 100;
export const defaultLogin = "Investor Login";

export const menuLinkHelp =
  "Use a full address that starts with https://, an address on this site that starts with one /, such as /about, or mailto: with an email address.";

/** Stricter than links inside a page. isSafeLink() refuses //, and the owner's own areas. */
export const isMenuLink = (address: string) =>
  isSafeLink(address) && /^(?:https:\/\/|mailto:[^@]+@|\/)/i.test(address);

const tooLong = `This is too long. Use at most ${mostLetters} characters.`;
const label = z.string().trim().max(mostLetters, tooLong);
const neededLabel = label.min(1, "Enter a label.");

const link = z.object({
  kind: z.literal("link"),
  label: neededLabel,
  href: z.string().trim().max(2000, menuLinkHelp).refine(isMenuLink, menuLinkHelp),
});
/** Only the id. The title, address and label of a page stay with the page. */
const page = z.object({ kind: z.literal("page"), id: z.uuid() });

export const storedItem = z.discriminatedUnion("kind", [page, link]);
export type StoredItem = z.infer<typeof storedItem>;

export const storedMenu = z.object({
  items: z.array(storedItem).max(mostItems),
  login: neededLabel,
});

const sentMenu = z.object({
  items: z
    .array(z.discriminatedUnion("kind", [page.extend({ label }), link]))
    .max(mostItems, `Use at most ${mostItems} links.`),
  login: neededLabel,
  /** Pages whose link was removed. */
  removed: z.array(z.uuid()).max(1000),
});
export type SentMenu = z.infer<typeof sentMenu>;

/** Messages by field: "login", "menu", or "[place].label" and "[place].href". */
export type MenuProblems = Record<string, string>;

export function checkMenu(raw: unknown): { menu: SentMenu } | { problems: MenuProblems } {
  const checked = sentMenu.safeParse(raw);
  if (checked.success) return { menu: checked.data };
  const problems: MenuProblems = {};
  for (const { path, message } of checked.error.issues) {
    const [part, place, field] = path;
    if (part === "login") problems.login ??= message;
    else if (part === "items" && typeof place === "number" && (field === "label" || field === "href")) {
      problems[`${place}.${field}`] ??= message;
    } else if (part === "items" && place === undefined) problems.menu ??= message;
    else problems.menu ??= "This menu cannot be saved. Load this page again.";
  }
  return { problems };
}
