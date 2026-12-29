import { FormField } from "@/components/form-field";
import { RichTextField } from "@/components/pages/rich-text-field";
import type { RichTextDoc } from "@/lib/rich-text/schema";
import type { SectionFormProps } from "../editor-values";

export function TextForm({ id, path, form, errorOf }: SectionFormProps) {
  return (
    <>
      <FormField
        {...form.register(`${path}.heading`)}
        id={`${id}-heading`}
        label="Heading"
        hint="You may leave it empty."
        error={errorOf("heading")}
      />
      <RichTextField
        id={`${id}-body`}
        label="Text"
        initial={form.getValues(`${path}.body`) as RichTextDoc}
        onChange={(body) => form.setValue(`${path}.body`, body)}
        error={errorOf("body")}
      />
    </>
  );
}
