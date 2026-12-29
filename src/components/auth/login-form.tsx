"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { signInInvestor, signInOwner } from "@/lib/auth/actions";
import type { OwnerArea } from "@/lib/auth/types";

/** Without an area this is the investor login. */
export function LoginForm({ area }: { area?: OwnerArea }) {
  const [state, action, working] = useActionState(area ? signInOwner : signInInvestor, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      {area ? <input type="hidden" name="area" value={area} /> : null}
      <FormField
        name="identifier"
        label={area ? "Email" : "Email or mobile number"}
        type={area ? "email" : "text"}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        defaultValue={state.values?.identifier}
        required
      />
      <FormField
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        maxLength={200}
        required
      />
      <Button type="submit" working={working}>
        Log in
      </Button>
    </form>
  );
}
