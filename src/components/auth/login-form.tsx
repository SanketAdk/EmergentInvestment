"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { TextLink } from "@/components/text-link";
import { signInInvestor, signInStaff } from "@/lib/auth/actions";
import type { StaffArea } from "@/lib/auth/types";

/** Without an area this is the investor login. */
export function LoginForm({ area }: { area?: StaffArea }) {
  const [state, action, working] = useActionState(area ? signInStaff : signInInvestor, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      {area ? <input type="hidden" name="area" value={area} /> : null}
      <FormField
        name="identifier"
        label={area ? "Username or email" : "Email or mobile number"}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        defaultValue={state.values?.identifier}
        required
      />
      <PasswordField
        name="password"
        label="Password"
        autoComplete="current-password"
        maxLength={200}
        required
      />
      <Button type="submit" working={working}>
        Log in
      </Button>
      {area ? (
        <p>
          <TextLink href="/admin/forgotten">Forgotten your password?</TextLink>
        </p>
      ) : null}
    </form>
  );
}
