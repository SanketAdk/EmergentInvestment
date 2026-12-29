import { z } from "zod";
import { defineSection } from "../define";

const content = z.object({
  heading: z.string().trim().max(160),
  intro: z.string().trim().max(800),
});

/** The place name of the first contact section on a page. The menu links to it. */
export const contactPlace = "contact";

/** The address, phone, email and social links come from the settings of the site. */
export const contact = defineSection({
  type: "contact",
  name: "Contact, with a message form",
  version: 1,
  arrangements: [
    { value: "form-right", label: "Form on the right" },
    { value: "form-below", label: "Form below" },
  ],
  content,
  empty: () => ({ heading: "", intro: "" }),
  missing: ({ heading }): Record<string, string> => (heading ? {} : { heading: "Add a heading." }),
  images: () => [],
});
