"use server";

import { refresh } from "next/cache";
import { type EmailState, finishEmailChange, startEmailChange } from "./email-change";
import { requestCode, setForgottenPassword } from "./recovery";
import { requireStaff } from "./session";
import type { FormState } from "./types";

/** Public: for staff who cannot log in. The answer never says who has an account. */
export async function askForCode(_state: FormState, form: FormData): Promise<FormState> {
  const typed = form.get("identifier");
  return {
    ...(await requestCode(typed)),
    values: { identifier: typeof typed === "string" ? typed.slice(0, 254) : "" },
  };
}

/** Public: the code from the email is the proof, in the browser that asked for it. */
export async function resetWithCode(_state: FormState, form: FormData): Promise<FormState> {
  return setForgottenPassword({
    code: form.get("code"),
    next: form.get("next"),
    repeat: form.get("repeat"),
  });
}

/** The database decides whose email this person may change. */
export async function sendEmailCode(_state: EmailState, form: FormData): Promise<EmailState> {
  const caller = await requireStaff("/admin");
  const typed = form.get("email");
  return {
    ...(await startEmailChange(caller, Object.fromEntries(form))),
    values: { email: typeof typed === "string" ? typed.slice(0, 254) : "" },
  };
}

export async function confirmEmail(_state: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/admin");
  const state = await finishEmailChange(Object.fromEntries(form));
  if (state.done) refresh();
  return state;
}
