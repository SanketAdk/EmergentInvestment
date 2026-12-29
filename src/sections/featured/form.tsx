import { FormField, SelectField, TextAreaField } from "@/components/form-field";
import type { SectionFormProps } from "../editor-values";
import { counts } from "./schema";

export function FeaturedForm({ id, path, form, errorOf }: SectionFormProps) {
  return (
    <>
      <FormField
        {...form.register(`${path}.heading`)}
        id={`${id}-heading`}
        label="Heading"
        error={errorOf("heading")}
      />
      <TextAreaField
        {...form.register(`${path}.intro`)}
        id={`${id}-intro`}
        label="Opening text"
        hint="You may leave it empty."
        error={errorOf("intro")}
      />
      <SelectField
        {...form.register(`${path}.count`)}
        id={`${id}-count`}
        label="How many"
        hint="The newest public ones. The list keeps itself up to date."
        options={counts.map((value) => ({ value, label: value }))}
      />
    </>
  );
}
