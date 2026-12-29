import "server-only";
import { randomUUID } from "node:crypto";
import { isAuthRetryableFetchError, isAuthSessionMissingError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { z } from "zod";
import { safeReason } from "@/lib/supabase/safe-reason";
import {
  beginAttempt,
  clearAttempts,
  findLoginProfile,
  internalAddress,
  type LoginProfile,
} from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { checkPassword } from "./check-password";
import { parseIdentifier } from "./identifier";
import { attemptKeys, typedAccount } from "./throttle";
import type { Role } from "./types";

export type SignInResult = "ok" | "incorrect" | "wait" | "unavailable";

const details = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
});

/** Supabase answers sooner for an unknown account, so every failure takes at least this long. */
const slowestAnswerMs = 1000;

const mayUse = (profile: LoginProfile | null, role: Role): profile is LoginProfile =>
  profile?.role === role && profile.status === "active";

/** The same steps for both entrances. A failure never sets a cookie or says why. */
export async function signIn(role: Role, input: unknown): Promise<SignInResult> {
  const started = performance.now();
  let result: SignInResult;
  try {
    result = await attempt(role, input);
  } catch (error) {
    console.error("A login failed:", safeReason(error));
    result = "unavailable";
  }
  if (result !== "ok") {
    const left = slowestAnswerMs - (performance.now() - started);
    if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
  }
  return result;
}

async function attempt(role: Role, input: unknown): Promise<SignInResult> {
  const parsed = details.safeParse(input);
  if (!parsed.success) return "incorrect";
  const { identifier: typed, password } = parsed.data;

  const address = visitorAddress(await headers());
  const keys = attemptKeys(`${role}-login`, typedAccount(typed), address);
  if (!(await beginAttempt(keys))) return "wait";

  // The owner signs in with an email address only.
  const identifier = parseIdentifier(typed);
  const profile =
    identifier && (role === "investor" || identifier.kind === "email")
      ? await findLoginProfile(identifier.kind, identifier.value)
      : null;
  const allowed = mayUse(profile, role);

  // For anyone else, ask about an account that does not exist: the same work,
  // and no session is ever opened that would have to be closed again.
  const loginEmail =
    allowed && role === "owner" && profile.email
      ? profile.email
      : internalAddress(allowed ? profile.id : randomUUID());
  const checked = await checkPassword(loginEmail, password, address);
  if (checked.result !== "correct") return checked.result;

  // The account may have been disabled in the meantime.
  if (!allowed || !mayUse(await findLoginProfile("id", profile.id), role)) {
    await checked.discard();
    return "incorrect";
  }

  await deleteCurrentSession();
  const { error } = await (await userClient()).auth.setSession(checked.tokens);
  if (error) {
    await checked.discard();
    throw error;
  }
  await clearAttempts(keys);
  return "ok";
}

/**
 * Deletes this browser's session in the database first, and only then its
 * cookies. The library's own signOut() does it the other way round, so if the
 * request failed the session would stay open with nobody able to see it.
 */
export async function deleteCurrentSession(): Promise<boolean> {
  const client = await userClient();
  const { data, error } = await client.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) return false;
  const token = data.session?.access_token;
  if (token) {
    const deleted = await client.auth.admin.signOut(token, "local");
    // Already gone is as good as deleted. The library has an error of its own
    // for a missing session; 401, 403 and 404 mean the account is gone too.
    const alreadyGone =
      isAuthSessionMissingError(deleted.error) ||
      [401, 403, 404].includes(deleted.error?.status ?? 0);
    if (deleted.error && !alreadyGone) {
      console.error("A session was not deleted:", safeReason(deleted.error));
      return false;
    }
  }
  await client.auth.signOut({ scope: "local" });
  return true;
}
