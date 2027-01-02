"use client";

import { useActionState, useState } from "react";
import { useHydrated } from "@/components/accounts/hydrated";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { confirmEmail, sendEmailCode } from "@/lib/auth/recovery-actions";
import type { EmailState } from "@/lib/auth/email-change";
import type { FormState } from "@/lib/auth/types";

type Props = {
  account: string;
  email: string | null;
  confirmed: boolean;
  /** Their name, when it is the account of somebody else. */
  of?: string;
};

/** Confirms the email of a staff account, or changes it. */
export function EmailForm({ account, email, confirmed, of }: Props) {
  const [started, start, starting] = useActionState<EmailState, FormData>(sendEmailCode, {});
  const [editing, setEditing] = useState(false);
  // The change that is over, so that the first form comes back.
  const [over, setOver] = useState<string>();
  const [ended, finish, finishing] = useActionState(async (before: FormState, form: FormData) => {
    const after = await confirmEmail(before, form);
    if (after.done) {
      setOver(String(form.get("change")));
      setEditing(false);
    }
    return after;
  }, {});
  const hydrated = useHydrated();
  // A later change is a new one, also after another was finished.
  const open = started.sent && started.sent.change !== over ? started.sent : null;
  const isDone = Boolean(ended.done) && !editing;

  if (open) {
    return (
      <form action={finish} className="space-y-8">
        <FormMessage state={{ error: ended.error }} />
        <input type="hidden" name="change" value={open.change} />
        <p className="max-w-text wrap-break-word">
          A code was sent to <strong>{open.to}</strong>.{" "}
          {of ? `Ask ${of} for it, for example by phone. ` : ""}It works for 10 minutes. Until then
          nothing changes.
        </p>
        <FormField
          name="code"
          id="email-code"
          label="Code from the email"
          hint="8 digits"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={20}
          error={ended.fields?.code}
          required
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" working={finishing}>
            Confirm email
          </Button>
          <Button variant="outline" disabled={finishing} onClick={() => setOver(open.change)}>
            Start again
          </Button>
        </div>
      </form>
    );
  }
  const about = (
    <div className="max-w-text space-y-4">
      {email ? <p className="font-bold wrap-break-word">{email}</p> : null}
      <p>
        {confirmed
          ? "This email is confirmed."
          : email
            ? "This email is not confirmed yet."
            : "There is no email yet."}{" "}
        {of
          ? "A code for a forgotten password goes only to a confirmed email. You confirm with your own password and code, and they tell you the code that arrives."
          : "If you forget your password, a code goes only to a confirmed email."}
      </p>
    </div>
  );
  if (!editing) {
    return (
      <div className="space-y-6">
        {isDone ? <FormMessage state={{ done: ended.done }} /> : null}
        {about}
        <Button variant="outline" disabled={!hydrated} onClick={() => setEditing(true)}>
          {confirmed || !email ? "Change email" : "Confirm or change email"}
        </Button>
      </div>
    );
  }
  return (
    <form action={start} className="space-y-8">
      <FormMessage state={{ error: started.error }} />
      {about}
      <input type="hidden" name="account" value={account} />
      <FormField
        name="email"
        id="new-email"
        label="Email"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        defaultValue={started.values?.email ?? email ?? ""}
        error={started.fields?.email}
        required
      />
      <PasswordField
        name="current"
        id="email-password"
        label={of ? "Your own password" : "Your current password"}
        autoComplete="current-password"
        maxLength={200}
        error={started.fields?.current}
        required
      />
      <FormField
        name="code"
        id="email-app-code"
        label="Code from your authenticator app"
        hint="6 digits"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        error={started.fields?.code}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" working={starting}>
          Send a code to this email
        </Button>
        <Button variant="outline" disabled={starting} onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
