import { useWatch } from "react-hook-form";
import { ImageField } from "@/components/pages/image-field";
import type { ImageUse } from "@/lib/rich-text/schema";
import type { SectionFormProps } from "../editor-values";
import { TextForm } from "../text/form";

export function TextImageForm(props: SectionFormProps) {
  const { id, path, form, errorOf } = props;
  const image = useWatch({ control: form.control, name: `${path}.image` }) as ImageUse | null;
  return (
    <>
      <TextForm {...props} />
      <ImageField
        id={`${id}-image`}
        value={image ?? null}
        onChange={(next) => form.setValue(`${path}.image`, next)}
        error={errorOf("image")}
      />
    </>
  );
}
