import "server-only";
import { listMenuPages, type PageInMenu } from "@/lib/pages/read";
import { userClient } from "@/lib/supabase/user-client";
import { inOrder, readStoredMenu } from "./resolve";

type OwnerItem =
  | ({ key: string; kind: "page" } & Omit<PageInMenu, "id">)
  | { key: string; kind: "link"; label: string; href: string };

/** The menu for the owner's screen, with ticked pages that visitors do not see yet. */
export async function readOwnerMenu(): Promise<{
  /** The next save says which menu it started from. */
  opened: string;
  items: OwnerItem[];
  login: string;
}> {
  const { data, error } = await (await userClient())
    .from("site_settings")
    .select("value, updated_at")
    .eq("key", "menu")
    .single();
  if (error) throw error;
  const { items, login } = readStoredMenu(data.value);
  return {
    opened: data.updated_at,
    login,
    items: inOrder(items, await listMenuPages()).map((item, index) => {
      if (item.kind === "link") return { ...item, key: `link-${index}` };
      const { id, ...page } = item.page;
      return { ...page, kind: "page", key: id };
    }),
  };
}
