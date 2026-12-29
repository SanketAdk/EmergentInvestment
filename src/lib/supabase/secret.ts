import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { ReadyOwner } from "@/lib/auth/types";
import type { Database } from "@/lib/database.types";
import type { InvestorDetails } from "@/lib/investors/details";
import { safeReason } from "./safe-reason";
import { setting } from "./settings";

/*
 * The only module that uses the secret key. It exports narrow functions, never
 * the client. Who may call each one is in section 10 of docs/SPEC.md.
 */
if (typeof window !== "undefined") {
  throw new Error("The secret key module must never be loaded in a browser.");
}

const neverCached: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

function secretClient() {
  return createClient<Database>(setting("SUPABASE_URL"), setting("SUPABASE_SECRET_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: neverCached },
  });
}

/** Investors sign in to Supabase with this. Nobody can receive mail there. */
export function internalAddress(id: string): string {
  return `${id}@logins.emergentinvestment.com`;
}

// ---------------------------------------------------------------------------
// Used by everyone, before or while signing in
// ---------------------------------------------------------------------------

/**
 * A fetch that adds the visitor's address to password checks and session
 * refreshes, so that Supabase limits each visitor and not our whole server.
 * Supabase accepts that header only with the secret key. Both calls answer with
 * an ordinary user session. Every other request goes out unchanged.
 */
export function forwardingFetch(address: string | null): typeof fetch {
  const project = new URL(setting("SUPABASE_URL"));
  const key = setting("SUPABASE_SECRET_KEY");
  return (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const grant = url.searchParams.get("grant_type");
    const forwarded =
      url.origin === project.origin &&
      url.pathname === "/auth/v1/token" &&
      (grant === "password" || grant === "refresh_token");
    if (!forwarded) return neverCached(input, init);

    const headers = new Headers(init?.headers);
    headers.set("apikey", key);
    headers.set("Authorization", `Bearer ${key}`);
    if (address) headers.set("Sb-Forwarded-For", address);
    return neverCached(input, { ...init, headers });
  };
}

export type AttemptKeys = { account_hash: string; ip_hash: string };

/** Counts the attempt first. False means: refuse. */
export async function beginAttempt(keys: AttemptKeys): Promise<boolean> {
  const { data, error } = await secretClient().rpc("begin_login_attempt", keys);
  if (error) throw error;
  return data === true;
}

export async function clearAttempts(keys: AttemptKeys): Promise<void> {
  const { error } = await secretClient().rpc("clear_login_attempts", keys);
  // Not worth refusing a correct login for: the attempts expire by themselves.
  if (error) console.error("Login attempts were not cleared:", safeReason(error));
}

export type LoginProfile = { id: string; role: string; status: string; email: string | null };

export async function findLoginProfile(
  by: "id" | "email" | "phone",
  value: string,
): Promise<LoginProfile | null> {
  const { data, error } = await secretClient()
    .from("profiles")
    .select("id, role, status, email")
    .eq(by, value)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Only for the caller's own id, taken from their session, after their new password is set. */
export async function clearMustChangePassword(ownId: string): Promise<void> {
  const { error } = await secretClient()
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", ownId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Used by the owner. The first argument can only come from requireOwner().
// Each one touches investor accounts only, never the owner's.
// ---------------------------------------------------------------------------

export type AccountResult = "ok" | "not-found" | "email-taken" | "phone-taken" | "failed";

function accountError(context: string, error: { code?: string; message?: string }): AccountResult {
  if (error.code === "23505") {
    return error.message?.includes("phone") ? "phone-taken" : "email-taken";
  }
  console.error(`${context}:`, safeReason(error));
  return "failed";
}

/** Changes one investor's row. The role filter keeps the owner's row out of reach. */
async function updateProfile(
  id: string,
  change: Partial<InvestorDetails> & { status?: string; must_change_password?: boolean },
): Promise<AccountResult> {
  const { data, error } = await secretClient()
    .from("profiles")
    .update(change)
    .eq("id", id)
    .eq("role", "investor")
    .select("id")
    .maybeSingle();
  if (error) return accountError("An investor was not updated", error);
  return data ? "ok" : "not-found";
}

async function endSessions(id: string): Promise<AccountResult> {
  const { error } = await secretClient().rpc("end_sessions", { user_id: id });
  return error ? accountError("Sessions were not ended", error) : "ok";
}

export async function createInvestor(
  _owner: ReadyOwner,
  details: InvestorDetails,
  password: string,
): Promise<{ result: AccountResult; id: string }> {
  const client = secretClient();
  const id = randomUUID();
  const created = await client.auth.admin.createUser({
    id,
    email: internalAddress(id),
    password,
    email_confirm: true,
  });
  if (created.error) return { result: accountError("An account was not created", created.error), id };

  const { error } = await client
    .from("profiles")
    .insert({ id, role: "investor", must_change_password: true, ...details });
  if (!error) return { result: "ok", id };

  // Without a profile the login opens nothing, but do not leave it behind.
  const removed = await client.auth.admin.deleteUser(id);
  if (removed.error) {
    console.error(`Remove the unused Auth user ${id} by hand:`, safeReason(removed.error));
  }
  return { result: accountError("A profile was not created", error), id };
}

export function updateInvestor(_owner: ReadyOwner, id: string, details: InvestorDetails) {
  return updateProfile(id, details);
}

/** In this order, so that a failure halfway never leaves the account more open. */
export async function issueInvestorPassword(
  _owner: ReadyOwner,
  id: string,
  password: string,
): Promise<AccountResult> {
  const flagged = await updateProfile(id, { must_change_password: true });
  if (flagged !== "ok") return flagged;
  const { error } = await secretClient().auth.admin.updateUserById(id, { password });
  if (error) return accountError("A password was not changed", error);
  return endSessions(id);
}

export async function setInvestorStatus(
  _owner: ReadyOwner,
  id: string,
  status: "active" | "disabled",
): Promise<AccountResult> {
  const updated = await updateProfile(id, { status });
  if (updated !== "ok" || status === "active") return updated;
  return endSessions(id);
}

/** The profile, its grants and its sessions go with the Auth user. */
export async function deleteInvestor(_owner: ReadyOwner, id: string): Promise<AccountResult> {
  if ((await findLoginProfile("id", id))?.role !== "investor") return "not-found";
  const { error } = await secretClient().auth.admin.deleteUser(id);
  return error ? accountError("An investor was not deleted", error) : "ok";
}

/** Investors' last sign-in, by account id. Only Supabase Auth knows it. */
export async function lastSignIns(owner: ReadyOwner): Promise<Map<string, string>> {
  const client = secretClient();
  const times = new Map<string, string>();
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    for (const user of data.users) {
      if (user.id !== owner.id && user.last_sign_in_at) times.set(user.id, user.last_sign_in_at);
    }
    if (data.users.length < perPage) return times;
  }
}
