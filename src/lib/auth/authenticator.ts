import "server-only";
import { isAuthApiError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { safeReason } from "@/lib/supabase/safe-reason";
import { beginAttempt, clearAttempts } from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { messages } from "./messages";
import { attemptKeys } from "./throttle";
import type { Caller } from "./types";

/*
 * Every function here acts on the caller's own account, through their own
 * session. src/lib/auth/actions.ts checks which step the owner is at first.
 */

export const mostAuthenticators = 2;

export type Authenticator = { id: string; name: string; addedAt: string };
export type NewAuthenticator = { id: string; qrCode: string; key: string };

/** Confirmed ones only. */
export async function listAuthenticators(): Promise<Authenticator[]> {
  const { data, error } = await (await userClient()).auth.mfa.listFactors();
  if (error) throw error;
  return data.totp.map((factor) => ({
    id: factor.id,
    name: factor.friendly_name ?? "Authenticator",
    addedAt: factor.created_at,
  }));
}

/** Starts a registration and removes any that was left unfinished. */
export async function startAuthenticator(): Promise<NewAuthenticator> {
  const client = await userClient();
  const { data: factors, error } = await client.auth.mfa.listFactors();
  if (error) throw error;
  for (const factor of factors.all.filter(({ status }) => status === "unverified")) {
    const removed = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (removed.error) throw removed.error;
  }

  const taken = new Set(factors.totp.map((factor) => factor.friendly_name));
  const friendlyName = ["Authenticator 1", "Authenticator 2"].find((name) => !taken.has(name));
  if (!friendlyName || factors.totp.length >= mostAuthenticators) {
    throw new Error("Too many authenticators");
  }
  const added = await client.auth.mfa.enroll({
    factorType: "totp",
    friendlyName,
    issuer: "Emergent Investment",
  });
  if (added.error) throw added.error;

  const { id, totp } = added.data;
  // Escaped, because the picture arrives as plain text inside the address.
  const picture = totp.qr_code.slice(totp.qr_code.indexOf(",") + 1);
  return {
    id,
    qrCode: `data:image/svg+xml,${encodeURIComponent(picture)}`,
    key: totp.secret,
  };
}

/** Passes a code. On success the session cookies are replaced with stronger ones. */
export async function passCode(
  caller: Caller,
  factorIds: string[],
  code: string,
): Promise<"ok" | "incorrect" | "wait" | "unavailable"> {
  try {
    // Six digits can be guessed, so these are counted like passwords.
    const keys = attemptKeys("code", caller.id, visitorAddress(await headers()));
    if (!(await beginAttempt(keys))) return "wait";

    const client = await userClient();
    for (const factorId of factorIds) {
      let { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      // Supabase wants both halves of this call from one address, and a hosted
      // server may use several. The code itself was not looked at, so try again.
      for (let again = 0; again < 2 && error?.code === "mfa_ip_address_mismatch"; again++) {
        ({ error } = await client.auth.mfa.challengeAndVerify({ factorId, code }));
      }
      if (!error) {
        await clearAttempts(keys);
        return "ok";
      }
      if (isAuthApiError(error) && error.status === 429) return "wait";
      if (!isAuthApiError(error) || error.code !== "mfa_verification_failed") throw error;
    }
    return "incorrect";
  } catch (error) {
    console.error("A code could not be checked:", safeReason(error));
    return "unavailable";
  }
}

export async function unregisterAuthenticator(factorId: string): Promise<void> {
  const { error } = await (await userClient()).auth.mfa.unenroll({ factorId });
  if (error) throw error;
}
