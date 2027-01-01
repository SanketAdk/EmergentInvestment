"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  addInvestorAccount,
  deleteAccount,
  editInvestorAccount,
  resetAccount,
  setAccountStatus,
} from "@/lib/accounts/change";
import { changedMeanwhile, isOld } from "@/lib/accounts/as-opened";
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
import { fieldErrors } from "@/lib/auth/new-password";
import { requireStaff } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/types";
import { investorForm } from "./details";
import { findInvestor } from "./list";

const fields = ["name", "email", "phone"];

export async function addInvestor(_state: IssueState, form: FormData): Promise<IssueState> {
  const staff = await requireStaff("/investors");
  const values = typedValues(form, fields);
  const parsed = investorForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<IssueState>(async () => {
    const added = await addInvestorAccount(staff, parsed.data);
    if (typeof added === "string") return { ...problemState(added), values };
    const name = parsed.data.full_name;
    return { issued: { name, password: added.password } };
  });
}

export async function editInvestor(_state: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/investors");
  const values = typedValues(form, fields);
  const parsed = investorForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<FormState>(async () => {
    const investor = await target(form, findInvestor);
    if (!investor) return problemState("not-found");
    if (isOld(form, investor)) return { error: changedMeanwhile, values };
    const result = await editInvestorAccount(investor.id, parsed.data);
    if (result !== "ok") return { ...problemState(result), values };
    refresh();
    return { done: "Saved." };
  });
}

export async function issuePassword(_state: IssueState, form: FormData): Promise<IssueState> {
  await requireStaff("/investors");
  return guarded<IssueState>(async () => {
    const investor = await target(form, findInvestor);
    if (!investor) return problemState("not-found");
    const reset = await resetAccount(investor.id, false);
    if (typeof reset === "string") return problemState(reset);
    return {
      issued: { name: investor.name, password: reset.password },
    };
  });
}

export async function changeInvestorStatus(_state: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/investors");
  const status = wantedStatus(form);
  if (!status.success) return { error: notDone };

  return guarded<FormState>(async () => {
    const investor = await target(form, findInvestor);
    if (!investor) return problemState("not-found");
    const result = await setAccountStatus(investor.id, status.data);
    if (result !== "ok") return problemState(result);
    const disabled = status.data === "disabled";
    refresh();
    const done = disabled ? "Disabled and logged out everywhere." : "Enabled again.";
    return { done };
  });
}

export async function removeInvestor(_state: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/investors");
  const state = await guarded<FormState>(async () => {
    const investor = await target(form, findInvestor);
    if (!investor) return problemState("not-found");
    if (!nameIsRight(form, investor.name)) {
      return { fields: { confirmName: "This is not the investor's name as shown above." } };
    }
    const result = await deleteAccount(investor.id);
    if (result !== "ok") return problemState(result);
    return {};
  });
  // Outside guarded(): redirect() works by throwing.
  if (Object.keys(state).length === 0) redirect("/investors");
  return state;
}
