"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { asOpened, openedField } from "@/lib/accounts/as-opened";
import { editInvestor } from "@/lib/investors/actions";
import type { Investor } from "@/lib/investors/list";
import { DetailFields } from "./detail-fields";

export function EditInvestorForm({ investor }: { investor: Investor }) {
  const [state, action, working] = useActionState(editInvestor, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={investor.id} />
      <input type="hidden" name={openedField} value={asOpened(investor)} />
      <DetailFields state={state} current={investor} />
      <Button type="submit" working={working}>
        Save
      </Button>
    </form>
  );
}
