import "server-only";
import { z } from "zod";
import type { FormState } from "@/lib/auth/types";
import { safeReason } from "@/lib/supabase/safe-reason";
import type { AccountProblem } from "./change";

/* What the forms for investors and for staff have in common. */

export const notDone = "It did not finish. Try again.";

/** The password travels only in this answer. It is never stored or logged. */
export type IssueState = FormState & { issued?: { name: string; password: string } };

export function typedValues(form: FormData, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, String(form.get(name) ?? "").slice(0, 254)]));
}

export function problemState(result: AccountProblem): FormState {
  switch (result) {
    case "email-taken":
      return { fields: { email: "Another account uses this email." } };
    case "phone-taken":
      return { fields: { phone: "Another account uses this number." } };
    case "username-taken":
      return { fields: { username: "Another account uses this username." } };
    case "full":
      return { error: "No place is free. Delete an account first: a disabled one counts too." };
    case "not-found":
      return { error: "This account no longer exists." };
    case "failed":
      return { error: notDone };
  }
}

/** Never lets an error out: Next.js would show a broken page. */
export async function guarded<State extends FormState>(
  work: () => Promise<State | FormState>,
): Promise<State | FormState> {
  try {
    return await work();
  } catch (error) {
    console.error("A change to an account failed:", safeReason(error));
    return { error: notDone };
  }
}

export async function target<Account>(
  form: FormData,
  find: (id: string) => Promise<Account | null>,
): Promise<Account | null> {
  const id = z.uuid().safeParse(form.get("id"));
  return id.success ? find(id.data) : null;
}

export const wantedStatus = (form: FormData) =>
  z.enum(["active", "disabled"]).safeParse(form.get("status"));

/** The name must be typed again before an account is deleted. */
export function nameIsRight(form: FormData, name: string): boolean {
  const typed = z.string().max(300).safeParse(form.get("confirmName"));
  return typed.success && typed.data.trim().replace(/\s+/g, " ") === name;
}
