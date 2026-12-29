"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { changeInvestorStatus } from "@/lib/investors/actions";

export function StatusForm({ id, disabled }: { id: string; disabled: boolean }) {
  const [state, action, working] = useActionState(changeInvestorStatus, {});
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
