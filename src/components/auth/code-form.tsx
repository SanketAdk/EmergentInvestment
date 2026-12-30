"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { submitCode } from "@/lib/auth/actions";
import type { FormState, StaffArea } from "@/lib/auth/types";

type Props = {
  area: StaffArea;
  state: FormState;
  action: (form: FormData) => void;
  working: boolean;
  /** The authenticator being registered. Without it this is a login code. */
  factorId?: string;
};

export function CodeForm({ area, state, action, working, factorId }: Props) {
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="area" value={area} />
      {factorId ? <input type="hidden" name="factorId" value={factorId} /> : null}
      <FormField
        name="code"
        label="Code from your authenticator app"
        hint="6 digits"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        error={state.fields?.code}
        required
      />
      <Button type="submit" working={working}>
        {factorId ? "Finish" : "Continue"}
      </Button>
    </form>
  );
}

/** The authenticator step of the owner login. */
export function LoginCodeForm({ area }: { area: StaffArea }) {
  const [state, action, working] = useActionState(submitCode, {});
  return <CodeForm area={area} state={state} action={action} working={working} />;
}
