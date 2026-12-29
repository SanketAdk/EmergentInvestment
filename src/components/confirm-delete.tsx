"use client";

import { type FormEvent, useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { useHydrated } from "@/components/investors/hydrated";
import type { FormState } from "@/lib/auth/types";

type Props = {
  id: string;
  /** What is deleted, for screen readers: there are many of these buttons. */
  name: string;
  question: string;
  action: (state: FormState, form: FormData) => Promise<FormState>;
};

export function ConfirmDelete({ id, name, question, action }: Props) {
  const hydrated = useHydrated();
  const [state, run, working] = useActionState(action, {});
  function ask(event: FormEvent) {
    if (!window.confirm(question)) event.preventDefault();
  }
  return (
    <form action={run} onSubmit={ask} className="space-y-3">
      {state.error ? <FormMessage state={state} /> : null}
      <input type="hidden" name="id" value={id} />
      <Button
        type="submit"
        size="small"
        variant="outline"
        aria-label={`Delete ${name}`}
        working={working}
        disabled={!hydrated}
      >
        Delete
      </Button>
    </form>
  );
}
