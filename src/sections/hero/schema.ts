import { z } from "zod";
import { optionalLink } from "@/lib/links";
import { defineSection, missingButton } from "../define";

const content = z.object({
  heading: z.string().trim().max(160),
  intro: z.string().trim().max(800),
  buttonLabel: z.string().trim().max(60),
  buttonLink: optionalLink,
});

export const hero = defineSection({
  type: "hero",
  name: "Large heading",
  version: 1,
  arrangements: [
    { value: "left", label: "Text on the left" },
    { value: "centre", label: "Text in the centre" },
  ],
  content,
  empty: () => ({ heading: "", intro: "", buttonLabel: "", buttonLink: "" }),
  missing: (value) => {
    const missing = missingButton(value);
    if (!value.heading) missing.heading = "Add a heading.";
    return missing;
  },
  images: () => [],
});
