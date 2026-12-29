import "server-only";
import { revalidatePath } from "next/cache";
import { menuMark, readMenu } from "@/lib/menu/live";
import { readDetails } from "@/lib/settings/live";
import { safeReason } from "@/lib/supabase/safe-reason";
import type { Expected } from "./commands";

/*
 * Next.js makes a stored page again on its next visit. It does so after the
 * answer has been sent, and does not report a failure. So the owner's browser
 * looks at the site afterwards, and offers "Refresh the site".
 */

export function refresh(path: string): void {
  try {
    revalidatePath(path);
  } catch (error) {
    console.error("A public page was not refreshed:", safeReason(error));
  }
}

/** Every public page, because each shows the menu. */
export function refreshAll(): void {
  try {
    revalidatePath("/", "layout");
  } catch (error) {
    console.error("The public pages were not refreshed:", safeReason(error));
  }
}

/** The menu and the settings as they should be on the site now. If it cannot be read, nothing matches it. */
export async function expectedMenu(): Promise<Expected> {
  try {
    return { path: "/", menu: menuMark(await readMenu(), await readDetails()) };
  } catch (error) {
    console.error("The menu could not be checked:", safeReason(error));
    return { path: "/", menu: "unknown" };
  }
}
