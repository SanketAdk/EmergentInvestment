import { FormField, TextAreaField } from "@/components/form-field";
import { TextLink } from "@/components/text-link";
import type { SectionFormProps } from "../editor-values";

export function ContactSectionForm({ id, path, form, errorOf }: SectionFormProps) {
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
      <p className="max-w-text">
        The address, phone, email and social links come from the{" "}
        <TextLink href="/admin/settings">settings of the site</TextLink>. The message form is always
        here. What people send is under <TextLink href="/admin/messages">Messages</TextLink>.
      </p>
    </>
  );
}
