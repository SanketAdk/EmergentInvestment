"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { issuePassword } from "@/lib/investors/actions";
import { useHydrated } from "./hydrated";
import { PasswordOnce } from "./password-once";

export function IssuePasswordForm({ id }: { id: string }) {
  const [state, action, working] = useActionState(issuePassword, {});
  const hydrated = useHydrated();
  return (
    <div className="space-y-8">
      <FormMessage state={state} />
      {/* The key shows a second password even if the first one was hidden. */}
      {state.issued ? <PasswordOnce key={state.issued.password} {...state.issued} /> : null}
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <Button type="submit" variant="outline" working={working} disabled={!hydrated}>
          Issue new password
        </Button>
      </form>
    </div>
  );
}
