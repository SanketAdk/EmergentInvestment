import { z } from "zod";
import { optionalLink } from "@/lib/links";
import { defineSection } from "../define";

const content = z.object({
  heading: z.string().trim().max(160),
  intro: z.string().trim().max(800),
  buttonLabel: z.string().trim().max(60),
  buttonLink: optionalLink,
});

export const callToAction = defineSection({
  type: "call-to-action",
  name: "Call to action",
  version: 1,
  arrangements: [
    { value: "beside", label: "Button beside the text" },
    { value: "centre", label: "Everything in the centre" },
  ],
  content,
  empty: () => ({ heading: "", intro: "", buttonLabel: "", buttonLink: "" }),
  missing: ({ heading, buttonLabel, buttonLink }) => ({
    ...(heading ? {} : { heading: "Add a heading." }),
    ...(buttonLabel ? {} : { buttonLabel: "Add the words on the button." }),
    ...(buttonLink ? {} : { buttonLink: "Add the link of the button." }),
  }),
  images: () => [],
});
