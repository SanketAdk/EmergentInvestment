import { z } from "zod";
import { optionalLink } from "@/lib/links";
import { defineSection, missingButton } from "../define";

const words = {
  heading: z.string().trim().max(160),
  intro: z.string().trim().max(800),
  buttonLabel: z.string().trim().max(60),
  buttonLink: optionalLink,
  /** The same in Nepali. Each may be empty. */
  headingNe: z.string().trim().max(160),
  introNe: z.string().trim().max(800),
  buttonLabelNe: z.string().trim().max(60),
};
const slide = z.object(words);
export type HeroSlide = z.infer<typeof slide>;

/** The scene has three states, so there are at most three slides, the first one included. */
export const mostMoreSlides = 2;

// The first slide is the section itself, as it was when there was only one.
const content = z.object({ ...words, slides: z.array(slide).max(mostMoreSlides) });
export type HeroContent = z.infer<typeof content>;

export const emptySlide = (): HeroSlide => ({
  heading: "",
  intro: "",
  buttonLabel: "",
  buttonLink: "",
  headingNe: "",
  introNe: "",
  buttonLabelNe: "",
});

/** Every slide in order. Only the layout with the scene shows more than the first. */
export const slidesOf = ({ slides, ...first }: HeroContent): HeroSlide[] => [first, ...slides];

function missingWords(value: HeroSlide): Record<string, string> {
  const missing = missingButton(value);
  if (!value.heading) missing.heading = "Add a heading.";
  if (value.buttonLabelNe && !value.buttonLabel) {
    missing.buttonLabel = "Add the words on this button in English too.";
  }
  return missing;
}

export const hero = defineSection({
  type: "hero",
  name: "Large heading",
  version: 2,
  arrangements: [
    { value: "left", label: "Text on the left" },
    { value: "centre", label: "Text in the centre" },
    { value: "scene", label: "Slides over the moving scene, full width" },
  ],
  content,
  empty: () => ({ ...emptySlide(), slides: [] }),
  missing: (value) => {
    const missing = missingWords(value);
    value.slides.forEach((more, index) => {
      for (const [field, message] of Object.entries(missingWords(more))) {
        missing[`slides-${index}-${field}`] = message;
      }
    });
    return missing;
  },
  images: () => [],
  upgrades: {
    // Version 1 had one slide, in English only.
    1: (old) =>
      // Anything that is no content stays as it is, so that it still counts as damaged.
      typeof old === "object" && old !== null ? { ...emptySlide(), slides: [], ...old } : old,
  },
});
