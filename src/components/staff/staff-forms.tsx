"use client";

import { useActionState } from "react";
import { useHydrated } from "@/components/accounts/hydrated";
import { PasswordOnce } from "@/components/accounts/password-once";
import { Button } from "@/components/button";
import { FormField, SelectField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { TextLink } from "@/components/text-link";
import { asOpened, openedField } from "@/lib/accounts/as-opened";
import { addEmployee, addOwner, editStaff, handOver } from "@/lib/staff/actions";
import { StaffFields } from "./staff-fields";

export function AddStaffForm({ role }: { role: "owner" | "employee" }) {
  const [state, action, working] = useActionState(role === "owner" ? addOwner : addEmployee, {});
  const hydrated = useHydrated();
  if (state.issued) {
    return (
      <div className="space-y-8">
        <FormMessage state={state} />
        <PasswordOnce {...state.issued} />
        <p>
          <TextLink href="/admin/staff">Back to all staff</TextLink>
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <StaffFields state={state} />
      <Button type="submit" working={working} disabled={!hydrated}>
        {role === "owner" ? "Add owner" : "Add employee"}
      </Button>
    </form>
  );
}

type Member = { id: string; name: string; username: string | null; email: string | null };

export function EditStaffForm({ member }: { member: Member }) {
  const [state, action, working] = useActionState(editStaff, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={member.id} />
      <input type="hidden" name={openedField} value={asOpened(member)} />
      <StaffFields state={state} current={member} />
      <Button type="submit" working={working}>
        Save
      </Button>
    </form>
  );
}

type HandoverProps = { owner: Member; employees: { id: string; name: string }[] };

/** For the superadmin. The two people change places. */
export function HandoverForm({ owner, employees }: HandoverProps) {
  const [state, action, working] = useActionState(handOver, {});
  return (
    <form action={action} className="space-y-8">
      <FormMessage state={state} />
      <input type="hidden" name="oldOwner" value={owner.id} />
      <SelectField
        id="newOwner"
        name="newOwner"
        label="New owner"
        defaultValue={state.values?.newOwner ?? ""}
        error={state.fields?.newOwner}
        options={[
          { value: "", label: "Choose an employee" },
          ...employees.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        required
      />
      {owner.username ? null : (
        <FormField
          name="username"
          label={`Username for ${owner.name}`}
          hint="They become an employee, and an employee needs a username."
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={30}
          defaultValue={state.values?.username ?? ""}
          error={state.fields?.username}
          required
        />
      )}
      <Button type="submit" variant="outline" working={working}>
        Hand over
      </Button>
    </form>
  );
}
