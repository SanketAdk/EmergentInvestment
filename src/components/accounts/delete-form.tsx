"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import type { FormState } from "@/lib/auth/types";

type Props = {
  id: string;
  name: string;
  label: string;
  /** The server action. It checks the caller itself. */
  remove: (state: FormState, form: FormData) => Promise<FormState>;
};

export function DeleteForm({ id, name, label, remove }: Props) {
  const [state, action, working] = useActionState(remove, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <FormField
        name="confirmName"
        label={label}
        hint={name}
        autoComplete="off"
        error={state.fields?.confirmName}
        required
      />
      <Button type="submit" variant="outline" working={working}>
        Delete for good
      </Button>
    </form>
  );
}
