import "server-only";
import { logActivity, notLogged } from "@/lib/activity-log";
import { homeSlug } from "@/lib/pages/address";
import type { Reply } from "@/lib/pages/commands";
import { expectedMenu, refreshAll } from "@/lib/pages/refresh";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { slugInLink } from "./resolve";
import { checkMenu, type MenuProblems, type StoredItem } from "./schema";

const ownPage =
  "This is one of your pages. Its link would break when you hide or move the page. Tick “Show in the menu” in the settings of the page instead.";

/** Saves the whole menu screen as the signed-in owner. The caller has already been confirmed. */
export async function saveMenu(request: { opened: string; menu?: unknown }): Promise<Reply> {
  const checked = checkMenu(request.menu);
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const { items, login, removed } = checked.menu;
  const client = await userClient();

  const pages = await client.from("pages").select("slug").neq("slug", homeSlug);
  if (pages.error) throw pages.error;
  const slugs = new Set(pages.data.map(({ slug }) => slug));
  const problems: MenuProblems = {};
  items.forEach((item, place) => {
    if (item.kind === "link" && slugs.has(slugInLink(item.href) ?? "")) {
      problems[`${place}.href`] = ownPage;
    }
  });
  if (Object.keys(problems).length > 0) return { result: "problems", problems };

  // The label of a page is kept with the page, where visitors read live pages only.
  const stored = items.map(
    (item): StoredItem => (item.kind === "page" ? { kind: "page", id: item.id } : item),
  );
  const labels = Object.fromEntries(
    items.flatMap((item) => (item.kind === "page" ? [[item.id, item.label]] : [])),
  );
  const { data: menuOpened, error } = await client.rpc("save_menu", {
    opened: request.opened,
    new_menu: { items: stored, login },
    page_labels: labels,
    removed_pages: removed,
  });
  if (error?.code === "EI409") {
    return {
      result: "failed",
      message:
        "The menu was saved somewhere else after you opened this screen, so yours is not saved. Load this page again to see the newest menu, then make your changes again.",
    };
  }
  if (error) {
    console.error("Saving the menu failed:", safeReason(error));
    return { result: "failed", message: "It did not finish. Check your connection and try again." };
  }
  refreshAll();
  const isLogged = await logActivity("menu.changed", { id: "menu", label: "Menu" });
  return {
    result: "done",
    message: isLogged ? "The menu is saved." : `The menu is saved. ${notLogged}`,
    menuOpened,
    expected: [await expectedMenu()],
  };
}
