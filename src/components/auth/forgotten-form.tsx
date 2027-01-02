"use client";

import { useActionState } from "react";
import { Button, ButtonLink } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { Notice } from "@/components/notice";
import { PasswordField } from "@/components/password-field";
import { passwordHint } from "@/lib/auth/new-password";
import { askForCode, resetWithCode } from "@/lib/auth/recovery-actions";

/** Both steps. The second one looks the same whether an email was sent or not. */
export function ForgottenForm() {
  const [asked, ask, asking] = useActionState(askForCode, {});
  const [reset, send, sending] = useActionState(resetWithCode, {});

  if (reset.done) {
    return (
      <div className="space-y-8">
        <FormMessage state={reset} />
        <ButtonLink href="/admin">Log in</ButtonLink>
      </div>
    );
  }
  return (
    <div className="space-y-16">
      <form action={ask} className="space-y-8">
        <FormMessage state={{ error: asked.error }} />
        <FormField
          name="identifier"
          label="Username or email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          defaultValue={asked.values?.identifier}
          error={asked.fields?.identifier}
          required
        />
        <Button type="submit" variant={asked.done ? "outline" : "solid"} working={asking}>
          {asked.done ? "Send another code" : "Send code"}
        </Button>
      </form>
      {asked.done ? (
        <section className="space-y-8 border-t-2 border-ink pt-10">
          <Notice title="Look in your email now.">
            <p>
              If this account can get a code, it is on its way to the confirmed email of the
              account. It works once, for 10 minutes, in this browser. Nothing after a few minutes?
              Look in the spam folder, then ask the owner for a new password.
            </p>
          </Notice>
          <form action={send} className="space-y-8">
            <FormField
              name="code"
              label="Code from the email"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={20}
              error={reset.fields?.code}
              required
            />
            <PasswordField
              name="next"
              label="New password"
              hint={passwordHint}
              autoComplete="new-password"
              error={reset.fields?.next}
              required
            />
            <PasswordField
              name="repeat"
              label="New password again"
              autoComplete="new-password"
              error={reset.fields?.repeat}
              required
            />
            <Button type="submit" working={sending}>
              Set new password
            </Button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
