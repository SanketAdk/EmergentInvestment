import { z } from "zod";
import { pathOf, tidyAddress } from "@/lib/pages/address";
import { defaultLogin, type StoredItem, storedItem, storedMenu } from "./schema";

export type MenuLink = { label: string; href: string };
/** What visitors get. The login is not one of the links: it is always there, at the end. */
export type Menu = { links: MenuLink[]; login: string };

export const loginOnly: Menu = { links: [], login: defaultLogin };

/** The stored menu, read so that one damaged link cannot break every page. */
export function readStoredMenu(value: unknown): {
  items: StoredItem[];
  login: string;
  damaged: number;
} {
  const outer = z
    .object({ items: z.array(z.unknown()).catch([]), login: storedMenu.shape.login.catch(defaultLogin) })
    .catch({ items: [], login: defaultLogin })
    .parse(value);
  const items = outer.items.flatMap((item) => {
    const read = storedItem.safeParse(item);
    return read.success ? [read.data] : [];
  });
  return { items, login: outer.login, damaged: outer.items.length - items.length };
}

type WebLink = Extract<StoredItem, { kind: "link" }>;
export type Placed<Page> = WebLink | { kind: "page"; page: Page };

/**
 * Puts the links in the owner's order. `pages` are those that may be shown, the
 * oldest first. One without a place yet goes last; a place without its page is
 * left out.
 */
export function inOrder<Page extends { id: string }>(
  items: readonly StoredItem[],
  pages: readonly Page[],
): Placed<Page>[] {
  const left = new Map(pages.map((page) => [page.id, page]));
  const placed: Placed<Page>[] = [];
  for (const item of items) {
    if (item.kind === "link") {
      placed.push(item);
      continue;
    }
    const page = left.get(item.id);
    if (page && left.delete(item.id)) placed.push({ kind: "page", page });
  }
  for (const page of left.values()) placed.push({ kind: "page", page });
  return placed;
}

export type MenuPage = { id: string; slug: string; title: string; menu_label: string | null };

export function resolveMenu(
  { items, login }: { items: readonly StoredItem[]; login: string },
  pages: readonly MenuPage[],
): Menu {
  return {
    links: inOrder(items, pages).map((item) =>
      item.kind === "link"
        ? { label: item.label, href: item.href }
        : { label: item.page.menu_label ?? item.page.title, href: pathOf(item.page.slug) },
    ),
    login,
  };
}

/** The stored name of the page that a checked link opens, if it opens one: "/About/#team" is "about". */
export function slugInLink(href: string): string | null {
  if (!href.startsWith("/")) return null;
  return tidyAddress(decodeURIComponent(new URL(href, "https://site.invalid").pathname)) || null;
}
