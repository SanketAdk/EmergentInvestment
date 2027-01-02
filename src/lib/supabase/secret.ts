import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Entrance, ReadyStaff } from "@/lib/auth/types";
import type { Database } from "@/lib/database.types";
import type { LoginOutcome } from "@/lib/logins/record";
import { mostExclusivePdfBytes } from "@/lib/research/pdf-rules";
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

/** People sign in to Supabase with this. Nobody can receive mail there. */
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

export type LoginProfile = { id: string; role: string; status: string; loginAddress: string };

export async function findLoginProfile(
  by: "id" | "email" | "phone" | "username",
  value: string,
): Promise<LoginProfile | null> {
  const { data, error } = await secretClient()
    .rpc("find_login", { by_kind: by, by_value: value })
    .maybeSingle();
  if (error) throw error;
  return data && { id: data.id, role: data.role, status: data.status, loginAddress: data.login_address };
}

/**
 * For the dashboard. The account comes from findLoginProfile() or the session,
 * and what was typed is never sent. It does not throw: nobody is kept out only
 * because this failed.
 */
export async function recordLogin(
  entrance: Entrance,
  outcome: LoginOutcome,
  account: string | null,
  device: string,
): Promise<void> {
  try {
    const { error } = await secretClient().rpc("record_login", {
      used_entrance: entrance,
      result: outcome,
      // The generated types do not know that this may be empty.
      person: account as string,
      used_device: device,
    });
    if (error) throw error;
  } catch (error) {
    console.error("A login was not recorded:", safeReason(error));
  }
}

// ---------------------------------------------------------------------------
// A forgotten password of staff. Nobody is signed in, so the database decides:
// it knows who may have a code, where it goes, and how often. See
// src/lib/auth/recovery.ts, the only caller.
// ---------------------------------------------------------------------------

/**
 * A code from Supabase Auth, and the confirmed address of the account to send it
 * to. Null for everybody who may not have one: the visitor must not learn that.
 */
export async function startRecovery(
  by: "email" | "username",
  value: string,
  key: string,
): Promise<{ to: string; code: string } | null> {
  const client = secretClient();
  const { data, error } = await client
    .rpc("start_recovery", { by_kind: by, by_value: value, token_hash: key })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Makes a code and sends nothing. A new one ends the one before.
  const made = await client.auth.admin.generateLink({ type: "recovery", email: data.login_address });
  if (made.error) throw made.error;
  return { to: data.email, code: made.data.properties.email_otp };
}

/** Counts a guess. Null when there is nothing left to guess. */
export async function guessRecovery(key: string): Promise<string | null> {
  const { data, error } = await secretClient().rpc("guess_recovery", { token_hash: key });
  if (error) throw error;
  return data;
}

/**
 * Sets the password of the account of this recovery, after Supabase Auth has
 * accepted its code. The database lets that happen once, records it first, and
 * ends every session before and after.
 */
export async function completeRecovery(
  key: string,
  password: string,
  device: string,
): Promise<{ to: string } | null> {
  const client = secretClient();
  const used = await client.rpc("use_recovery", { token_hash: key, used_device: device }).maybeSingle();
  if (used.error) throw used.error;
  if (!used.data) return null;
  const { account, email } = used.data;
  const changed = await client.auth.admin.updateUserById(account, { password });
  const worked = !changed.error;
  const finished = await client.rpc("finish_recovery", { token_hash: key, worked });
  if (changed.error) throw changed.error;
  if (finished.error) throw finished.error;
  return { to: email };
}

/**
 * Only after the password and the authenticator code of the caller were checked
 * a moment ago, in this session. The change itself runs as that person.
 */
export async function noteIdentityChecked(staff: ReadyStaff, session: string): Promise<void> {
  const { error } = await secretClient().rpc("note_identity_checked", { person: staff.id, session });
  if (error) throw error;
}

/** Only for the caller's own id, taken from their session, after their new password is set. */
export async function clearMustChangePassword(ownId: string): Promise<void> {
  const { error } = await secretClient().rpc("password_was_changed", { target: ownId });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// One marked copy of an exclusive PDF, for an investor. Investors cannot open the
// original, so only this key can fetch it. The database has allowed this one copy
// just now, as the investor, and says which file it is. It answers once.
// ---------------------------------------------------------------------------

declare const allowedCopy: unique symbol;
/** Only startCopy() in src/lib/pdf-copies/give.ts makes one. */
export type StartedCopy = { id: string; readonly [allowedCopy]: true };

export type TakenCopy = {
  item: string;
  title: string;
  number: string;
  investorName: string;
  startedAt: string;
  /** Still encrypted. */
  sealedPassword: string;
  original: Uint8Array;
};

/** Null when the copy was taken before, is older than a minute, or is too large. */
export async function takeCopy(copy: StartedCopy): Promise<TakenCopy | null> {
  const client = secretClient();
  const { data, error } = await client.rpc("take_pdf_copy", { copy: copy.id }).maybeSingle();
  if (error) throw error;
  if (!data || data.size_bytes > mostExclusivePdfBytes) return null;
  // With a signal Next.js keeps no second copy of the answer in memory.
  const file = await client.storage
    .from("private-pdfs")
    .download(data.file_path, {}, { signal: AbortSignal.timeout(60_000) });
  if (file.error) throw file.error;
  return {
    item: data.publication_id,
    title: data.title,
    number: data.number,
    investorName: data.investor_name,
    startedAt: data.started_at,
    sealedPassword: data.sealed,
    original: new Uint8Array(await file.data.arrayBuffer()),
  };
}

/** False when it could not be noted. Then the copy must not be given out. */
export async function finishCopy(copy: StartedCopy, worked: boolean): Promise<boolean> {
  const { data, error } = await secretClient().rpc("finish_pdf_copy", { copy: copy.id, worked });
  if (error) console.error("The end of a copy was not noted:", safeReason(error));
  return data === true;
}

// ---------------------------------------------------------------------------
// Used by staff. The first argument proves that the caller was confirmed.
// Supabase Auth keeps the logins and passwords, and only this key can make them.
// Everything else about an account is changed by the database, as the person who
// is signed in: see src/lib/accounts/change.ts. That is also where the rules are.
// ---------------------------------------------------------------------------

/** A login without a profile. It opens nothing until the database has added one. */
export async function createLogin(_staff: ReadyStaff, password: string): Promise<string | null> {
  const id = randomUUID();
  const { error } = await secretClient().auth.admin.createUser({
    id,
    email: internalAddress(id),
    password,
    email_confirm: true,
  });
  if (error) console.error("A login was not created:", safeReason(error));
  return error ? null : id;
}

/** Takes back a login that the database did not want. */
export async function removeUnusedLogin(_staff: ReadyStaff, id: string): Promise<void> {
  // Never one with a profile, whatever the caller says.
  if (await findLoginProfile("id", id)) throw new Error("This login is in use");
  const { error } = await secretClient().auth.admin.deleteUser(id);
  if (error) console.error(`Remove the unused Auth user ${id} by hand:`, safeReason(error));
}

declare const allowed: unique symbol;
/** An account that the database let this person reset. Only beginReset() makes one. */
export type StartedReset = { id: string; readonly [allowed]: true };

export async function setPassword(reset: StartedReset, password: string): Promise<boolean> {
  const { error } = await secretClient().auth.admin.updateUserById(reset.id, { password });
  if (error) console.error("A password was not changed:", safeReason(error));
  return !error;
}

/** The last sign-in of these investors, by account id. Only Supabase Auth knows it. */
export async function lastSignIns(
  _staff: ReadyStaff,
  investors: ReadonlySet<string>,
): Promise<Map<string, string>> {
  const client = secretClient();
  const times = new Map<string, string>();
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    for (const user of data.users) {
      if (investors.has(user.id) && user.last_sign_in_at) times.set(user.id, user.last_sign_in_at);
    }
    if (data.users.length < perPage) return times;
  }
}
