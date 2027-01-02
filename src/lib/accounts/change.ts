import "server-only";
import { temporaryPassword } from "@/lib/auth/temporary-password";
import type { ReadyStaff } from "@/lib/auth/types";
import { safeReason } from "@/lib/supabase/safe-reason";
import {
  createLogin,
  removeUnusedLogin,
  setPassword,
  type StartedReset,
} from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";

/*
 * Changes to accounts, as the person who is signed in. The database compares
 * their role with that of the account, so the rules are there and not here. An
 * account that they may not touch counts as one that does not exist.
 */

export type AccountProblem =
  | "not-found"
  | "email-taken"
  | "phone-taken"
  | "username-taken"
  | "full"
  | "failed";
export type AccountResult = "ok" | AccountProblem;

type DatabaseError = { code?: string; message?: string };

function problem(context: string, error: DatabaseError): AccountProblem {
  if (error.code === "EI404") return "not-found";
  if (error.code === "EI430") return "full";
  if (error.code === "23505") {
    if (error.message?.includes("username")) return "username-taken";
    return error.message?.includes("phone") ? "phone-taken" : "email-taken";
  }
  console.error(`${context}:`, safeReason(error));
  return "failed";
}

type Client = Awaited<ReturnType<typeof userClient>>;

async function change(
  context: string,
  run: (client: Client) => PromiseLike<{ error: DatabaseError | null }>,
): Promise<AccountResult> {
  const { error } = await run(await userClient());
  return error ? problem(context, error) : "ok";
}

export type NewAccount = { id: string; password: string };

/** The login first, then the profile. If the database refuses, the login goes again. */
async function add(
  staff: ReadyStaff,
  addProfile: (client: Client, id: string) => PromiseLike<{ error: DatabaseError | null }>,
): Promise<NewAccount | AccountProblem> {
  const password = temporaryPassword();
  const id = await createLogin(staff, password);
  if (!id) return "failed";
  const result = await change("An account was not added", (client) => addProfile(client, id));
  if (result === "ok") return { id, password };
  await removeUnusedLogin(staff, id);
  return result;
}

export type InvestorDetails = { full_name: string; email: string | null; phone: string | null };

// The generated types do not know that these texts may be empty.
const orNull = (text: string | null) => text as string;

export const addInvestorAccount = (staff: ReadyStaff, details: InvestorDetails) =>
  add(staff, (client, id) =>
    client.rpc("add_investor", {
      new_id: id,
      new_name: details.full_name,
      new_email: orNull(details.email),
      new_phone: orNull(details.phone),
    }),
  );

export const editInvestorAccount = (id: string, details: InvestorDetails) =>
  change("An investor was not changed", (client) =>
    client.rpc("edit_investor", {
      target: id,
      new_name: details.full_name,
      new_email: orNull(details.email),
      new_phone: orNull(details.phone),
    }),
  );

export type StaffDetails = { full_name: string; username: string; email: string | null };

export const addStaffAccount = (
  staff: ReadyStaff,
  role: "owner" | "employee",
  details: StaffDetails,
) =>
  add(staff, (client, id) =>
    client.rpc("add_staff", {
      new_id: id,
      new_role: role,
      new_name: details.full_name,
      new_username: details.username,
      new_email: orNull(details.email),
    }),
  );

/** Not the email: see src/lib/auth/email-change.ts. */
export const editStaffAccount = (id: string, details: Omit<StaffDetails, "email">) =>
  change("A staff account was not changed", (client) =>
    client.rpc("edit_staff", {
      target: id,
      new_name: details.full_name,
      new_username: details.username,
    }),
  );

export const setAccountStatus = (id: string, status: "active" | "disabled") =>
  change("An account was not switched", (client) =>
    client.rpc("set_account_status", { target: id, new_status: status }),
  );

export const deleteAccount = (id: string) =>
  change("An account was not deleted", (client) => client.rpc("delete_account", { target: id }));

export const handOverOwnership = (oldOwner: string, newOwner: string, username: string | null) =>
  change("The role was not handed over", (client) =>
    client.rpc("hand_over_ownership", {
      old_owner: oldOwner,
      new_owner: newOwner,
      old_owner_username: orNull(username),
    }),
  );

/**
 * A new temporary password, and if asked no authenticator any more. The database
 * locks the account first and says whether this person may do it at all, so a
 * failure halfway never leaves the account more open.
 */
export async function resetAccount(
  id: string,
  removeAuthenticators: boolean,
): Promise<{ password: string } | AccountProblem> {
  const begun = await change("A reset was not started", (client) =>
    client.rpc("begin_reset", { target: id, remove_authenticators: removeAuthenticators }),
  );
  if (begun !== "ok") return begun;
  const password = temporaryPassword();
  if (!(await setPassword({ id } as StartedReset, password))) {
    // The database has recorded the reset already, so this says that it stopped.
    await change("An unfinished reset was not recorded", (client) =>
      client.rpc("record_unfinished_reset", { target: id }),
    );
    return "failed";
  }
  const finished = await change("A reset was not finished", (client) =>
    client.rpc("finish_reset", { target: id }),
  );
  return finished === "ok" ? { password } : finished;
}
