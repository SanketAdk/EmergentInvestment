"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity, notLogged } from "@/lib/activity-log";
import { fieldErrors } from "@/lib/auth/new-password";
import { requireOwner } from "@/lib/auth/session";
import { temporaryPassword } from "@/lib/auth/temporary-password";
import type { FormState } from "@/lib/auth/types";
import { safeReason } from "@/lib/supabase/safe-reason";
import {
  type AccountResult,
  createInvestor,
  deleteInvestor,
  issueInvestorPassword,
  setInvestorStatus,
  updateInvestor,
} from "@/lib/supabase/secret";
import { investorForm } from "./details";
import { findInvestor, type Investor } from "./list";

const notDone = "It did not finish. Try again.";

/** The password travels only in this answer. It is never stored or logged. */
export type IssueState = FormState & { issued?: { name: string; password: string } };

function typedValues(form: FormData): Record<string, string> {
  const text = (name: string) => String(form.get(name) ?? "").slice(0, 254);
  return { name: text("name"), email: text("email"), phone: text("phone") };
}

function problem(result: Exclude<AccountResult, "ok">): FormState {
  switch (result) {
    case "email-taken":
      return { fields: { email: "Another account uses this email." } };
    case "phone-taken":
      return { fields: { phone: "Another account uses this number." } };
    case "not-found":
      return { error: "This investor no longer exists." };
    case "failed":
      return { error: notDone };
  }
}

/** Never lets an error out: Next.js would show a broken page. */
async function guarded<State extends FormState>(
  work: () => Promise<State | FormState>,
): Promise<State | FormState> {
  try {
    return await work();
  } catch (error) {
    console.error("An investor action failed:", safeReason(error));
    return { error: notDone };
  }
}

async function target(form: FormData): Promise<Investor | null> {
  const id = z.uuid().safeParse(form.get("id"));
  return id.success ? findInvestor(id.data) : null;
}

export async function addInvestor(_state: IssueState, form: FormData): Promise<IssueState> {
  const owner = await requireOwner("/investors");
  const values = typedValues(form);
  const parsed = investorForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<IssueState>(async () => {
    const password = temporaryPassword();
    const { result, id } = await createInvestor(owner, parsed.data, password);
    if (result !== "ok") return { ...problem(result), values };
    const name = parsed.data.full_name;
    const logged = await logActivity("investor.added", { id, label: name });
    return { issued: { name, password }, error: logged ? undefined : notLogged };
  });
}

export async function editInvestor(_state: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner("/investors");
  const values = typedValues(form);
  const parsed = investorForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  return guarded<FormState>(async () => {
    const investor = await target(form);
    if (!investor) return problem("not-found");
    const result = await updateInvestor(owner, investor.id, parsed.data);
    if (result !== "ok") return { ...problem(result), values };
    const logged = await logActivity("investor.edited", {
      id: investor.id,
      label: parsed.data.full_name,
    });
    refresh();
    return { done: logged ? "Saved." : `Saved. ${notLogged}` };
  });
}

export async function issuePassword(_state: IssueState, form: FormData): Promise<IssueState> {
  const owner = await requireOwner("/investors");
  return guarded<IssueState>(async () => {
    const investor = await target(form);
    if (!investor) return problem("not-found");
    const password = temporaryPassword();
    const result = await issueInvestorPassword(owner, investor.id, password);
    if (result !== "ok") return problem(result);
    const logged = await logActivity("investor.password-issued", {
      id: investor.id,
      label: investor.name,
    });
    return { issued: { name: investor.name, password }, error: logged ? undefined : notLogged };
  });
}

export async function changeInvestorStatus(_state: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner("/investors");
  const status = z.enum(["active", "disabled"]).safeParse(form.get("status"));
  if (!status.success) return { error: notDone };

  return guarded<FormState>(async () => {
    const investor = await target(form);
    if (!investor) return problem("not-found");
    const result = await setInvestorStatus(owner, investor.id, status.data);
    if (result !== "ok") return problem(result);
    const disabled = status.data === "disabled";
    const logged = await logActivity(disabled ? "investor.disabled" : "investor.enabled", {
      id: investor.id,
      label: investor.name,
    });
    refresh();
    const done = disabled ? "Disabled and logged out everywhere." : "Enabled again.";
    return { done: logged ? done : `${done} ${notLogged}` };
  });
}

export async function removeInvestor(_state: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner("/investors");
  const typed = z.string().max(300).safeParse(form.get("confirmName"));

  const state = await guarded<FormState>(async () => {
    const investor = await target(form);
    if (!investor) return problem("not-found");
    if (!typed.success || typed.data.trim().replace(/\s+/g, " ") !== investor.name) {
      return { fields: { confirmName: "This is not the investor's name as shown above." } };
    }
    const result = await deleteInvestor(owner, investor.id);
    if (result !== "ok") return problem(result);
    const logged = await logActivity("investor.deleted", { id: investor.id, label: investor.name });
    return logged ? {} : { done: `Deleted. ${notLogged}` };
  });
  // Outside guarded(): redirect() works by throwing.
  if (Object.keys(state).length === 0) redirect("/investors");
  return state;
}
