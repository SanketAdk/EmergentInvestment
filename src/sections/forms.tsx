import type { ComponentType } from "react";
import { ContactSectionForm } from "./contact/form";
import type { SectionFormProps } from "./editor-values";
import { FeaturedForm } from "./featured/form";
import { HeadingFields, HeroForm } from "./hero/form";
import { PrinciplesForm } from "./principles/form";
import type { SectionType } from "./registry";
import { TextForm } from "./text/form";
import { TextImageForm } from "./text-image/form";

/** How each type is edited. Kept apart from the registry, which the public site uses. */
export const forms: Record<SectionType, ComponentType<SectionFormProps>> = {
  hero: HeroForm,
  text: TextForm,
  "text-image": TextImageForm,
  principles: PrinciplesForm,
  "featured-research": FeaturedForm,
  "featured-documents": FeaturedForm,
  // The same fields: heading, text and button.
  "call-to-action": HeadingFields,
  contact: ContactSectionForm,
};

/** In the order of the buttons that add them. */
export const typesToAdd: readonly SectionType[] = [
  "hero",
  "text",
  "text-image",
  "principles",
  "featured-research",
  "featured-documents",
  "call-to-action",
  "contact",
];
