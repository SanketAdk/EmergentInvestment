import "server-only";
import { createHmac } from "node:crypto";
import type { AttemptKeys } from "@/lib/supabase/secret";
import { setting } from "@/lib/supabase/settings";
import { parseIdentifier } from "./identifier";

/** What is being guessed. Each has its own count. */
type Purpose = "investor-login" | "owner-login" | "code" | "current-password";

/** Keyed, because a plain hash of a phone number is easy to reverse. */
export function attemptKeys(purpose: Purpose, account: string, address: string | null): AttemptKeys {
  const hash = (text: string) =>
    createHmac("sha256", setting("LOGIN_THROTTLE_SECRET")).update(text).digest("hex");
  return {
    account_hash: hash(`${purpose}:${account}`),
    ip_hash: hash(`address:${address ?? "unknown"}`),
  };
}

/** For the limit of the message form. Its count is apart from the logins. */
export const messageKey = (address: string | null): string =>
  createHmac("sha256", setting("LOGIN_THROTTLE_SECRET"))
    .update(`message:${address ?? "unknown"}`)
    .digest("hex");

/**
 * What a login attempt is counted against. It depends only on what was typed,
 * never on whether the account exists, so the limit gives nothing away.
 */
export function typedAccount(typed: string): string {
  return parseIdentifier(typed)?.value ?? typed.trim().toLowerCase();
}
