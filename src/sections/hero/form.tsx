import { FormField, TextAreaField } from "@/components/form-field";
import type { SectionFormProps } from "../editor-values";

export function HeroForm({ id, path, form, errorOf }: SectionFormProps) {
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
        hint="One or two sentences under the heading. You may leave it empty."
        error={errorOf("intro")}
      />
      <FormField
        {...form.register(`${path}.buttonLabel`)}
        id={`${id}-buttonLabel`}
        label="Words on the button"
        hint="Leave this and the link empty for no button."
        error={errorOf("buttonLabel")}
      />
      <FormField
        {...form.register(`${path}.buttonLink`)}
        id={`${id}-buttonLink`}
        label="Link of the button"
        hint="Such as https://example.com, or /about for a page on this site."
        error={errorOf("buttonLink")}
      />
    </>
  );
}
