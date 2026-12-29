import type { ComponentType } from "react";
import type { SectionFormProps } from "./editor-values";
import { HeroForm } from "./hero/form";
import type { SectionType } from "./registry";
import { TextForm } from "./text/form";
import { TextImageForm } from "./text-image/form";

/** How each type is edited. Kept apart from the registry, which the public site uses. */
export const forms: Record<SectionType, ComponentType<SectionFormProps>> = {
  hero: HeroForm,
  text: TextForm,
  "text-image": TextImageForm,
};

/** The types the owner can add now. Text with image needs uploads, from part 6. */
export const typesToAdd: readonly SectionType[] = ["hero", "text"];
