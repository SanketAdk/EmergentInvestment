"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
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
      <PasswordField
        name="current"
        label={temporary ? "Temporary password" : "Current password"}
        autoComplete="current-password"
        maxLength={200}
        error={state.fields?.current}
        required
      />
      <PasswordField
        name="next"
        label="New password"
        hint={passwordHint}
        autoComplete="new-password"
        error={state.fields?.next}
        required
      />
      <PasswordField
        name="repeat"
        label="New password again"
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
