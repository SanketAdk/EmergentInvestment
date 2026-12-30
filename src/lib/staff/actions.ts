"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  addStaffAccount,
  deleteAccount,
  editStaffAccount,
  handOverOwnership,
  resetAccount,
  setAccountStatus,
} from "@/lib/accounts/change";
import {
  guarded,
  type IssueState,
  nameIsRight,
  notDone,
  problemState,
  target,
  typedValues,
  wantedStatus,
} from "@/lib/accounts/form";
import { logActivity, notLogged } from "@/lib/activity-log";
import { fieldErrors } from "@/lib/auth/new-password";
import { requireManager } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/types";
import { handoverForm, staffForm } from "./details";
import { findStaff } from "./list";

/*
 * Staff accounts, for the superadmin and the owner. The database compares the
 * two roles again: nobody reaches their own rank, a higher one, or themselves.
 */

const fields = ["name", "username", "email"];

async function add(role: "owner" | "employee", form: FormData): Promise<IssueState> {
  const manager = await requireManager();
  const values = typedValues(form, fields);
  if (role === "owner" && manager.role !== "superadmin") return { error: notDone, values };
  const parsed = staffForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<IssueState>(async () => {
    const added = await addStaffAccount(manager, role, parsed.data);
    if (typeof added === "string") return { ...problemState(added), values };
    const name = parsed.data.full_name;
    const logged = await logActivity("staff.added", { id: added.id, label: name });
    return { issued: { name, password: added.password }, error: logged ? undefined : notLogged };
  });
}

export async function addEmployee(_state: IssueState, form: FormData): Promise<IssueState> {
  return add("employee", form);
}

export async function addOwner(_state: IssueState, form: FormData): Promise<IssueState> {
  return add("owner", form);
}

export async function editStaff(_state: FormState, form: FormData): Promise<FormState> {
  await requireManager();
  const values = typedValues(form, fields);
  const parsed = staffForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<FormState>(async () => {
    const member = await target(form, findStaff);
    if (!member) return problemState("not-found");
    const result = await editStaffAccount(member.id, parsed.data);
    if (result !== "ok") return { ...problemState(result), values };
    const logged = await logActivity("staff.edited", { id: member.id, label: parsed.data.full_name });
    refresh();
    return { done: logged ? "Saved." : `Saved. ${notLogged}` };
  });
}

async function reset(form: FormData, removeAuthenticators: boolean): Promise<IssueState> {
  await requireManager();
  return guarded<IssueState>(async () => {
    const member = await target(form, findStaff);
    if (!member) return problemState("not-found");
    const done = await resetAccount(member.id, removeAuthenticators);
    if (typeof done === "string") return problemState(done);
    const logged = await logActivity(
      removeAuthenticators ? "staff.authenticator-reset" : "staff.password-issued",
      { id: member.id, label: member.name },
    );
    return {
      issued: { name: member.name, password: done.password },
      error: logged ? undefined : notLogged,
    };
  });
}

export async function issueStaffPassword(_state: IssueState, form: FormData): Promise<IssueState> {
  return reset(form, false);
}

/** With a new password: the old one alone must not be enough to register another. */
export async function resetStaffAuthenticator(
  _state: IssueState,
  form: FormData,
): Promise<IssueState> {
  return reset(form, true);
}

export async function changeStaffStatus(_state: FormState, form: FormData): Promise<FormState> {
  await requireManager();
  const status = wantedStatus(form);
  if (!status.success) return { error: notDone };

  return guarded<FormState>(async () => {
    const member = await target(form, findStaff);
    if (!member) return problemState("not-found");
    const result = await setAccountStatus(member.id, status.data);
    if (result !== "ok") return problemState(result);
    const disabled = status.data === "disabled";
    const logged = await logActivity(disabled ? "staff.disabled" : "staff.enabled", {
      id: member.id,
      label: member.name,
    });
    refresh();
    const done = disabled ? "Disabled and logged out everywhere." : "Enabled again.";
    return { done: logged ? done : `${done} ${notLogged}` };
  });
}

export async function removeStaff(_state: FormState, form: FormData): Promise<FormState> {
  await requireManager();
  const state = await guarded<FormState>(async () => {
    const member = await target(form, findStaff);
    if (!member) return problemState("not-found");
    if (!nameIsRight(form, member.name)) {
      return { fields: { confirmName: "This is not the name as shown above." } };
    }
    const result = await deleteAccount(member.id);
    if (result !== "ok") return problemState(result);
    const logged = await logActivity("staff.deleted", { id: member.id, label: member.name });
    return logged ? {} : { done: `Deleted. ${notLogged}` };
  });
  // Outside guarded(): redirect() works by throwing.
  if (Object.keys(state).length === 0) redirect("/admin/staff");
  return state;
}

/** The owner and an employee change places, in one step of the database. */
export async function handOver(_state: FormState, form: FormData): Promise<FormState> {
  const manager = await requireManager();
  const values = typedValues(form, ["newOwner", "username"]);
  if (manager.role !== "superadmin") return { error: notDone };
  const parsed = handoverForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<FormState>(async () => {
    const { oldOwner, newOwner, username } = parsed.data;
    const [before, after] = [await findStaff(oldOwner), await findStaff(newOwner)];
    if (!before || !after) return problemState("not-found");
    if (!before.username && !username) {
      return { fields: { username: "An employee needs a username. Choose one." }, values };
    }
    const result = await handOverOwnership(oldOwner, newOwner, username);
    if (result !== "ok") return { ...problemState(result), values };
    const logged = await logActivity("staff.ownership-handed-over", {
      id: newOwner,
      label: `${before.name} to ${after.name}`,
    });
    refresh();
    const done = `${after.name} is the owner now. Both have to log in again.`;
    return { done: logged ? done : `${done} ${notLogged}` };
  });
}
