"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { removeInvestor } from "@/lib/investors/actions";

export function DeleteInvestorForm({ id, name }: { id: string; name: string }) {
  const [state, action, working] = useActionState(removeInvestor, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <FormField
        name="confirmName"
        label="Type the investor's name to delete the account"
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
