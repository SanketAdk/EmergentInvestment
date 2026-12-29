import { FormField } from "@/components/form-field";
import type { FormState } from "@/lib/auth/types";

type Props = {
  state: FormState;
  current?: { name: string; email: string | null; phone: string | null };
};

export function DetailFields({ state, current }: Props) {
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
        name="email"
        label="Email"
        hint="An email, a mobile number, or both. They can log in with either."
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        defaultValue={values?.email ?? current?.email ?? ""}
        error={fields?.email}
      />
      <FormField
        name="phone"
        label="Mobile number"
        hint="Without a country code it is read as a Nepali number."
        inputMode="tel"
        autoComplete="off"
        maxLength={40}
        defaultValue={values?.phone ?? current?.phone ?? ""}
        error={fields?.phone}
      />
    </>
  );
}
