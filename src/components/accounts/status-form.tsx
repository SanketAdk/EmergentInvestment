"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import type { FormState } from "@/lib/auth/types";

type Props = {
  id: string;
  disabled: boolean;
  /** The server action. It checks the caller itself. */
  change: (state: FormState, form: FormData) => Promise<FormState>;
};

export function StatusForm({ id, disabled, change }: Props) {
  const [state, action, working] = useActionState(change, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={disabled ? "active" : "disabled"} />
      <Button type="submit" variant="outline" working={working}>
        {disabled ? "Enable this account" : "Disable this account"}
      </Button>
    </form>
  );
}
