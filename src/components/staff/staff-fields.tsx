import { FormField } from "@/components/form-field";
import type { FormState } from "@/lib/auth/types";

type Props = {
  state: FormState;
  current?: { name: string; username: string | null; email: string | null };
};

export function StaffFields({ state, current }: Props) {
  const { fields, values } = state;
  return (
    <>
      <FormField
        name="name"
        label="Name"
        autoComplete="off"
        maxLength={200}
        defaultValue={values?.name ?? current?.name}
        error={fields?.name}
        required
      />
      <FormField
        name="username"
        label="Username"
        hint="They log in with this. 3 to 30 letters, digits, dots, hyphens or underscores."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        defaultValue={values?.username ?? current?.username ?? ""}
        error={fields?.username}
        required
      />
      {current ? null : (
        // Later it changes in a form of its own, which asks who is changing it.
        <FormField
          name="email"
          label="Email"
          hint="Not needed. With one, they can log in with either. They confirm it under “Your account”."
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          defaultValue={values?.email ?? ""}
          error={fields?.email}
        />
      )}
    </>
  );
}
