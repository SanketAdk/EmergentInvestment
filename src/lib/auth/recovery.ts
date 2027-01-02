import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { describeDevice } from "@/lib/activity/device";
import { dateAndTime } from "@/lib/dates";
import { canSendEmail, sendEmail } from "@/lib/email/send";
import { safeReason } from "@/lib/supabase/safe-reason";
import { beginAttempt, completeRecovery, guessRecovery, startRecovery } from "@/lib/supabase/secret";
import { passwordClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { parseStaffIdentifier } from "./identifier";
import { messages } from "./messages";
import { chosenPassword, fieldErrors } from "./new-password";
import { attemptKeys, recoveryKey, typedAccount } from "./throttle";
import type { FormState } from "./types";

/*
 * A forgotten password of staff. Supabase Auth makes and checks the code. What
 * is typed here only finds the account: the address always comes from there.
 *
 * It never logs anybody in. It sets a new password and ends every session, and
 * then the normal login follows, with the code of the authenticator app.
 */

const cookieName = "recovery";
const cookie = { httpOnly: true, secure: true, sameSite: "strict", path: "/admin" } as const;
const lastsSeconds = 10 * 60;
/** Every refusal takes this long, whatever it was that failed. */
const slowestRefusalMs = 2000;

export const recoveryWorks = canSendEmail;

const identifierField = z.string().trim().min(1).max(254);

/**
 * The same answer, as fast, for every account and for none: whether there is one
 * is looked up only after this answer has gone out.
 */
export async function requestCode(input: unknown): Promise<FormState> {
  const typed = identifierField.safeParse(input);
  if (!typed.success) return { fields: { identifier: "Enter your username or email." } };
  if (!recoveryWorks()) return { error: messages.failed };
  try {
    const address = visitorAddress(await headers());
    if (!(await beginAttempt(attemptKeys("recovery", typedAccount(typed.data), address)))) {
      return { error: messages.wait };
    }
  } catch (error) {
    console.error("A recovery was not started:", safeReason(error));
    return { error: messages.failed };
  }
  const token = randomBytes(32).toString("base64url");
  (await cookies()).set(cookieName, token, { ...cookie, maxAge: lastsSeconds });
  after(() => sendCode(typed.data, recoveryKey(token)));
  return { done: "sent" };
}

async function sendCode(typed: string, key: string): Promise<void> {
  try {
    const identifier = parseStaffIdentifier(typed);
    if (!identifier || identifier.kind === "phone") return;
    const started = await startRecovery(identifier.kind, identifier.value, key);
    if (!started) return;
    await sendEmail({
      to: started.to,
      subject: "Your code for a new password",
      text: `Your code is ${started.code}

It works once, for 10 minutes, on the page where you asked for it. After that you log in with your new password and your authenticator app, as always.

Did you not ask for this? Then you need not do anything. Never give this code to anybody, also not to somebody who says they work with us.`,
    });
  } catch (error) {
    console.error("A recovery code was not sent:", safeReason(error));
  }
}

const notRight = "This code is not correct, or it does not work any more. Check it, or ask for a new one.";

const codeField = z
  .string()
  .max(50)
  .transform((text) => text.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^[0-9]{6,10}$/));

/** Checks the code and sets the new password. */
export async function setForgottenPassword(input: { code: unknown; next: unknown; repeat: unknown }): Promise<FormState> {
  // First what says nothing about an account, so no guess is lost on it.
  const password = chosenPassword.safeParse(input);
  const code = codeField.safeParse(input.code);
  const fields = {
    ...(password.success ? {} : fieldErrors(password.error)),
    ...(code.success ? {} : { code: "Enter the digits from the email." }),
  };
  if (!password.success || !code.success) return { fields };

  const started = performance.now();
  let isSet = false;
  try {
    isSet = await guess(code.data, password.data.next);
  } catch (error) {
    console.error("A password was not set again:", safeReason(error));
  }
  if (isSet) {
    (await cookies()).set(cookieName, "", { ...cookie, maxAge: 0 });
    return { done: "Your new password is set, and every device is logged out. Log in with it now." };
  }
  const left = slowestRefusalMs - (performance.now() - started);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
  return { fields: { code: notRight } };
}

async function guess(code: string, password: string): Promise<boolean> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const sent = await headers();
  const address = visitorAddress(sent);
  if (!(await beginAttempt(attemptKeys("recovery-code", token, address)))) return false;

  const key = recoveryKey(token);
  const loginAddress = await guessRecovery(key);
  if (!loginAddress) return false;
  // It keeps the session it gets in memory. That session ends below.
  const client = passwordClient(address);
  const checked = await client.auth.verifyOtp({ email: loginAddress, token: code, type: "recovery" });
  if (checked.error) return false;

  const completed = await completeRecovery(key, password, describeDevice(sent.get("user-agent")));
  if (!completed) {
    await client.auth.signOut({ scope: "local" });
    return false;
  }
  after(() =>
    sendEmail({
      to: completed.to,
      subject: "Your password was changed",
      text: `The password of your staff account was set again with a code from your email, on ${dateAndTime.format(new Date())}. Every device was logged out. Your authenticator app stays as it was.

Was this not you? Then somebody can read your email. Change the password of your mailbox, and call the owner or the administrator of the website at once.`,
    }),
  );
  return true;
}
