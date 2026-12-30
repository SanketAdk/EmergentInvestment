"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { changeInvestorPassword, changeStaffPassword } from "@/lib/auth/actions";
import { passwordHint } from "@/lib/auth/new-password";
import type { StaffArea } from "@/lib/auth/types";

type Props = {
  /** The owner's area. Without it this is an investor's form. */
  area?: StaffArea;
  /** True while they are on a password that was given to them. */
  temporary?: boolean;
};

export function ChangePasswordForm({ area, temporary = false }: Props) {
  const [state, action, working] = useActionState(
    area ? changeStaffPassword : changeInvestorPassword,
    {},
  );
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      {area ? <input type="hidden" name="area" value={area} /> : null}
      <FormField
        name="current"
        label={temporary ? "Temporary password" : "Current password"}
        type="password"
        autoComplete="current-password"
        maxLength={200}
        error={state.fields?.current}
        required
      />
      <FormField
        name="next"
        label="New password"
        hint={passwordHint}
        type="password"
        autoComplete="new-password"
        error={state.fields?.next}
        required
      />
      <FormField
        name="repeat"
        label="New password again"
        type="password"
        autoComplete="new-password"
        error={state.fields?.repeat}
        required
      />
      <Button type="submit" working={working}>
        Change password
      </Button>
    </form>
  );
}
