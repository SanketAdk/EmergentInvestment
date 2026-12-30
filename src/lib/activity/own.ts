import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

type OwnChange = "password-changed" | "authenticator-added" | "authenticator-removed";

/**
 * Staff changing their own password or authenticators. Supabase Auth keeps both,
 * so the database cannot record them in the same step as everything else. The
 * entry is written first, and throws when it cannot be: then nothing may happen.
 */
export async function recordOwnChange(what: OwnChange): Promise<void> {
  const { error } = await (await userClient()).rpc("record_own_change", { what });
  if (error) throw error;
}

/** Says that the change recorded before it did not finish. */
export async function recordUnfinishedChange(): Promise<void> {
  try {
    const { error } = await (await userClient()).rpc("record_own_change", { what: "change-unfinished" });
    if (error) throw error;
  } catch (error) {
    console.error("An unfinished change was not recorded:", safeReason(error));
  }
}
