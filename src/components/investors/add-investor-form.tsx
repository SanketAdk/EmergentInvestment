"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { TextLink } from "@/components/text-link";
import { addInvestor } from "@/lib/investors/actions";
import { DetailFields } from "./detail-fields";
import { useHydrated } from "@/components/accounts/hydrated";
import { PasswordOnce } from "@/components/accounts/password-once";

export function AddInvestorForm() {
  const [state, action, working] = useActionState(addInvestor, {});
  const hydrated = useHydrated();

  if (state.issued) {
    return (
      <div className="space-y-8">
        <FormMessage state={state} />
        <PasswordOnce {...state.issued} />
        <p>
          <TextLink href="/investors">Back to all investors</TextLink>
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <DetailFields state={state} />
      <Button type="submit" working={working} disabled={!hydrated}>
        Add investor
      </Button>
    </form>
  );
}
