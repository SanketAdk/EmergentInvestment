"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import type { IssueState } from "@/lib/accounts/form";
import { useHydrated } from "./hydrated";
import { PasswordOnce } from "./password-once";

type Props = {
  id: string;
  /** The server action. It checks the caller itself. */
  issue: (state: IssueState, form: FormData) => Promise<IssueState>;
  label?: string;
};

export function IssuePasswordForm({ id, issue, label = "Issue new password" }: Props) {
  const [state, action, working] = useActionState(issue, {});
  const hydrated = useHydrated();
  return (
    <div className="space-y-8">
      <FormMessage state={state} />
      {/* The key shows a second password even if the first one was hidden. */}
      {state.issued ? <PasswordOnce key={state.issued.password} {...state.issued} /> : null}
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <Button type="submit" variant="outline" working={working} disabled={!hydrated}>
          {label}
        </Button>
      </form>
    </div>
  );
}
