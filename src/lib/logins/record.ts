import "server-only";
import { headers } from "next/headers";
import { describeDevice } from "@/lib/activity/device";
import { recordLogin } from "@/lib/supabase/secret";
import type { Entrance } from "@/lib/auth/types";

export type LoginOutcome = "ok" | "password" | "code" | "limit";

/**
 * Notes a login for the dashboard. An unknown account is noted as that, never
 * with what was typed. A login does not fail because it could not be noted.
 */
export async function noteLogin(
  entrance: Entrance,
  outcome: LoginOutcome,
  account: string | null,
): Promise<void> {
  await recordLogin(entrance, outcome, account, describeDevice((await headers()).get("user-agent")));
}
