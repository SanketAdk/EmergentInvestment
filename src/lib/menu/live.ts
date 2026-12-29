import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import type { SiteDetails } from "@/lib/settings/details";
import { unavailable, visitorClient } from "@/lib/supabase/visitor-client";
import { type Menu, readStoredMenu, resolveMenu } from "./resolve";

/** The menu that visitors see now. It throws when the database cannot be read. */
export const readMenu = cache(async (): Promise<Menu> => {
  const client = visitorClient();
  const [settings, pages] = await Promise.all([
    client.from("site_settings").select("value").eq("key", "menu").maybeSingle(),
    client
      .from("pages")
      .select("id, slug, title, menu_label")
      .eq("in_menu", true)
      .order("created_at")
      .order("id"),
  ]);
  if (settings.error) unavailable(settings.error);
  if (pages.error) unavailable(pages.error);
  const stored = readStoredMenu(settings.data?.value);
  if (stored.damaged > 0) console.error(`Menu: ${stored.damaged} damaged links were left out.`);
  return resolveMenu(stored, pages.data);
});

/** Changes whenever the menu or the settings do. The owner's browser looks for it on the site. */
export function menuMark({ links, login }: Menu, details: SiteDetails): string {
  const text = JSON.stringify([links.map(({ label, href }) => [label, href]), login, details]);
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}
