import type { z } from "zod";

export type Theme = "light" | "dark";

/** Everything about a section type except how it looks and how it is edited. */
export type SectionDefinition<
  Type extends string = string,
  Content = unknown,
  Arrangement extends string = string,
> = {
  type: Type;
  /** Shown to the owner. */
  name: string;
  /** Raise it when the content changes shape, and add the step to `upgrades`. */
  version: number;
  arrangements: readonly { value: Arrangement; label: string }[];
  /** The only definition of the content. It allows a draft that is not finished. */
  content: z.ZodType<Content>;
  empty: () => NoInfer<Content>;
  /** What must still be filled in before publishing, as a message per field. */
  missing: (content: NoInfer<Content>) => Record<string, string>;
  /** The media ids it uses. */
  images: (content: NoInfer<Content>) => string[];
  /** From each old version to the next one. Drafts and history still hold them. */
  upgrades?: Readonly<Record<number, (old: unknown) => unknown>>;
};

export function defineSection<
  const Type extends string,
  Content,
  const Arrangement extends string,
>(
  definition: SectionDefinition<Type, Content, Arrangement>,
): SectionDefinition<Type, Content, Arrangement> {
  return definition;
}

/** A button needs both its label and its link, or neither. */
export function missingButton(content: {
  buttonLabel: string;
  buttonLink: string;
}): Record<string, string> {
  if (content.buttonLabel && !content.buttonLink) {
    return { buttonLink: "Add the link for this button, or remove its label." };
  }
  if (content.buttonLink && !content.buttonLabel) {
    return { buttonLabel: "Add the words on this button, or remove its link." };
  }
  return {};
}

/** Each image needs a description, unless it is decorative. */
export function missingDescriptions(
  images: readonly { alt: string; decorative: boolean }[],
): boolean {
  return images.some(({ alt, decorative }) => !decorative && alt.trim() === "");
}

export const describeImage =
  "Describe the image for people who cannot see it, or mark it as decorative.";
