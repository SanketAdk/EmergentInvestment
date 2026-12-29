import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { settingSchemas } from "./schema";

/** The owner's words at the top of the portal. Only an active investor may read them. */
export async function readWelcome(): Promise<string> {
  const { data, error } = await (await userClient())
    .from("site_settings")
    .select("value")
    .eq("key", "portal")
    .maybeSingle();
  // The research below it matters more than this text.
  if (error) console.error("The welcome text was not read:", safeReason(error));
  const read = settingSchemas.portal.safeParse(data?.value);
  return read.success ? read.data.welcome : "";
}
