import type { SectionFormProps } from "../editor-values";
import { TextForm } from "../text/form";

/** Choosing the image comes with part 6 of stage 5. Until then the editor does not offer this type. */
export function TextImageForm(props: SectionFormProps) {
  return <TextForm {...props} />;
}
