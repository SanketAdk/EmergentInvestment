import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { canSendEmail, sendEmail } from "@/lib/email/send";
import { safeReason } from "@/lib/supabase/safe-reason";
import { beginAttempt, clearAttempts, noteIdentityChecked } from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { listAuthenticators, passCode } from "./authenticator";
import { checkPassword } from "./check-password";
import { normalizeEmail } from "./identifier";
import { messages } from "./messages";
import { fieldErrors } from "./new-password";
import { attemptKeys, emailCodeKey } from "./throttle";
import type { FormState, ReadyStaff } from "./types";

/*
 * The email of a staff account is where a code for a new password goes. So it
 * changes only after the person who changes it has proved who they are again, and
 * after a code that was sent to the new address came back.
 */

export type EmailState = FormState & { sent?: { change: string; to: string } };

const startForm = z.object({
  account: z.uuid(),
  email: z.string().transform((text, context) => {
    const email = normalizeEmail(text);
    if (email) return email;
    context.addIssue({ code: "custom", message: "This is not an email address." });
    return z.NEVER;
  }),
  current: z.string().min(1, "Enter your current password.").max(200, "This is too long."),
  code: z
    .string()
    .max(50)
    .transform((text) => text.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[0-9]{6}$/, "Enter the 6 digits from your app.")),
});

const finishForm = z.object({
  change: z.uuid(),
  code: z
    .string()
    .max(50)
    .transform((text) => text.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^[0-9]{8}$/, "Enter the 8 digits from the email.")),
});

const wayOut: Record<string, EmailState | undefined> = {
  "23505": { fields: { email: "Another account uses this email." } },
  EI404: { error: "This account no longer exists." },
  EI429: { error: "You have asked for many codes. Wait an hour, then try again." },
};

export async function startEmailChange(caller: ReadyStaff, input: unknown): Promise<EmailState> {
  if (!canSendEmail()) return { error: "The site cannot send email yet, so no address can be confirmed." };
  const parsed = startForm.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { account, email, current, code } = parsed.data;
  try {
    const problem = await proveAgain(caller, current, code);
    if (problem) return problem;

    const change = randomUUID();
    const sentCode = String(randomInt(100_000_000)).padStart(8, "0");
    const { error } = await (await userClient()).rpc("start_email_change", {
      target: account,
      new_email: email,
      change_id: change,
      code_hash: emailCodeKey(change, sentCode),
    });
    if (error) {
      const known = wayOut[error.code];
      if (known) return known;
      throw error;
    }
    const sent = await sendEmail({
      to: email,
      subject: "Confirm this email address",
      text: `Your code is ${sentCode}

It confirms this address for a staff account of our website. It works once, for 10 minutes. ${caller.id === account ? "Enter it on the page where you asked for it." : `${caller.fullName} asked for it: give it to them yourself, for example by phone.`}

Do you know nothing about this? Then ignore this email, and nothing changes.`,
    });
    if (sent !== "sent") return { error: "The email could not be sent, so nothing changes. Try again later." };
    return { sent: { change, to: email } };
  } catch (error) {
    console.error("An email change was not started:", safeReason(error));
    return { error: messages.failed };
  }
}

/** The password and a code from the app, now, and not only at the login. */
async function proveAgain(caller: ReadyStaff, password: string, code: string): Promise<EmailState | null> {
  if (!caller.loginEmail) return { error: messages.failed };
  const address = visitorAddress(await headers());
  const keys = attemptKeys("current-password", caller.id, address);
  if (!(await beginAttempt(keys))) return { error: messages.wait };
  const checked = await checkPassword(caller.loginEmail, password, address);
  if (checked.result === "incorrect") return { fields: { current: messages.wrongCurrentPassword } };
  if (checked.result !== "correct") {
    return { error: checked.result === "wait" ? messages.wait : messages.failed };
  }
  await checked.discard();
  await clearAttempts(keys);

  const passed = await passCode(caller, (await listAuthenticators()).map(({ id }) => id), code);
  if (passed === "incorrect") return { fields: { code: messages.wrongCode } };
  if (passed !== "ok") return { error: messages[passed] };

  const { data } = await (await userClient()).auth.getClaims();
  const session = z.uuid().parse(data?.claims.session_id);
  await noteIdentityChecked(caller, session);
  return null;
}

export async function finishEmailChange(input: unknown): Promise<FormState> {
  const parsed = finishForm.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { change, code } = parsed.data;
  try {
    const { data, error } = await (await userClient())
      .rpc("finish_email_change", { change_id: change, code_hash: emailCodeKey(change, code) })
      .single();
    if (error) {
      const known = wayOut[error.code];
      if (known) return { error: known.error ?? known.fields?.email };
      throw error;
    }
    if (data.result === "wrong") return { fields: { code: "This code is not correct." } };
    if (data.result !== "done") {
      return { error: "This code does not work any more. Start again to get a new one." };
    }
    if (data.old_email && data.old_email !== data.new_email) {
      await sendEmail({
        to: data.old_email,
        subject: "The email of your account was changed",
        text: `This address no longer belongs to a staff account of our website: another one took its place. Codes for a new password do not come here any more.

Was this a surprise? Call the owner or the administrator of the website at once.`,
      });
    }
    return { done: "The email is confirmed." };
  } catch (error) {
    console.error("An email change was not finished:", safeReason(error));
    return { error: messages.failed };
  }
}

/** Read as the signed-in person, who may see it of themselves and those they manage. */
export async function isEmailConfirmed(account: string): Promise<boolean> {
  const { data, error } = await (await userClient()).rpc("is_email_confirmed", { target: account });
  if (error) throw error;
  return data;
}
