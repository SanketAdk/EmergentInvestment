import "server-only";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { type OwnerStep, ownerStep } from "./owner-step";
import type { Caller, OwnerArea, ReadyOwner } from "./types";

type Session =
  | { state: "signed-in"; caller: Caller }
  | { state: "signed-out" }
  | { state: "unavailable" };

function unavailable(error: unknown): { state: "unavailable" } {
  console.error("The session could not be checked:", safeReason(error));
  return { state: "unavailable" };
}

/**
 * Checks the token, then reads the caller's own profile as themselves. The
 * database returns it only while the session still exists and is not too old.
 */
export const readSession = cache(async (): Promise<Session> => {
  try {
    const client = await userClient();
    const { data, error } = await client.auth.getClaims();
    if (error) {
      return isAuthRetryableFetchError(error) ? unavailable(error) : { state: "signed-out" };
    }
    if (!data) return { state: "signed-out" };

    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("id, role, status, full_name, email, phone, must_change_password")
      .eq("id", data.claims.sub)
      .maybeSingle();
    if (profileError) return unavailable(profileError);
    if (!profile || profile.status !== "active") return { state: "signed-out" };
    if (profile.role !== "owner" && profile.role !== "investor") return { state: "signed-out" };

    return {
      state: "signed-in",
      caller: {
        id: profile.id,
        role: profile.role,
        fullName: profile.full_name,
        email: profile.email,
        phone: profile.phone,
        mustChangePassword: profile.must_change_password,
        passedCode: data.claims.aal === "aal2",
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return unavailable(error);
  }
});

/** Every private investor page and action calls this. */
export async function requireInvestor(): Promise<Caller> {
  const session = await readSession();
  if (
    session.state !== "signed-in" ||
    session.caller.role !== "investor" ||
    session.caller.mustChangePassword
  ) {
    // It shows the login, the change-password screen, or that login is unavailable.
    redirect("/login");
  }
  return session.caller;
}

export type OwnerGate =
  | { step: "login" | "unavailable"; caller?: undefined }
  | { step: Exclude<OwnerStep, "login" | "unavailable">; caller: Caller };

/** How far the owner has come. Used by the login screens and by requireOwner(). */
export async function ownerGate(): Promise<OwnerGate> {
  const session = await readSession();
  if (session.state === "unavailable") return { step: "unavailable" };
  if (session.state === "signed-out" || session.caller.role !== "owner") return { step: "login" };

  const { caller } = session;
  let authenticators = 0;
  if (!caller.passedCode) {
    const { data, error } = await (await userClient()).auth.mfa.listFactors();
    // Never read a failure as "none registered": that would skip the code.
    if (error) return { step: unavailable(error).state };
    authenticators = data.totp.length;
  }
  const step = ownerStep({ ...caller, authenticators });
  return step === "login" || step === "unavailable" ? { step } : { step, caller };
}

/** Every private owner page and action calls this. */
export async function requireOwner(area: OwnerArea): Promise<ReadyOwner> {
  const gate = await ownerGate();
  if (gate.step !== "ready") redirect(area);
  return gate.caller as ReadyOwner;
}
