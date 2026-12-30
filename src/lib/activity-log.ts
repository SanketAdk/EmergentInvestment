import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

type Action =
  | "investor.added"
  | "investor.edited"
  | "investor.password-issued"
  | "investor.disabled"
  | "investor.enabled"
  | "investor.deleted"
  | "page.added"
  | "page.published"
  | "page.unpublished"
  | "page.hidden"
  | "page.shown"
  | "page.address-changed"
  | "page.deleted"
  | "page.added-to-menu"
  | "page.removed-from-menu"
  | "menu.changed"
  | "research.added"
  | "research.published"
  | "research.unpublished"
  | "research.address-changed"
  | "research.readers-changed"
  | "research.made-public"
  | "research.made-exclusive"
  | "research.deleted"
  | "settings.changed"
  | "image.deleted"
  | "message.deleted"
  | "staff.added"
  | "staff.edited"
  | "staff.password-issued"
  | "staff.authenticator-reset"
  | "staff.disabled"
  | "staff.enabled"
  | "staff.deleted"
  | "staff.ownership-handed-over"
  | "own.password-changed"
  | "own.authenticator-added"
  | "own.authenticator-removed";

/**
 * Adds an entry as the signed-in person; the database fills in who and when.
 * Never pass a password, a code or a key. Returns false if it was not written.
 */
export async function logActivity(
  action: Action,
  target: { id: string; label: string },
): Promise<boolean> {
  const { error } = await (await userClient())
    .from("activity_log")
    .insert({ action, target_id: target.id, target_label: target.label });
  if (error) console.error(`${action} was not logged:`, safeReason(error));
  return !error;
}

export const notLogged = "It could not be written to the activity log.";
