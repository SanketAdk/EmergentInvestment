"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { editInvestor } from "@/lib/investors/actions";
import type { Investor } from "@/lib/investors/list";
import { DetailFields } from "./detail-fields";

export function EditInvestorForm({ investor }: { investor: Investor }) {
  const [state, action, working] = useActionState(editInvestor, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={investor.id} />
      <DetailFields state={state} current={investor} />
      <Button type="submit" working={working}>
        Save
      </Button>
    </form>
  );
}
