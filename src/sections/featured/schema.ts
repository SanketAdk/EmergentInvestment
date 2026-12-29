import { z } from "zod";
import { defineSection } from "../define";

export const counts = ["1", "3", "5", "10"] as const;

const content = z.object({
  heading: z.string().trim().max(160),
  intro: z.string().trim().max(800),
  /** How many of the newest ones. */
  count: z.enum(counts),
});

/*
 * Only the newest public items, never a choice by hand. The items themselves are
 * not in the page: it is stored, and the title of an item that became exclusive
 * would stay in it. The browser asks for them on every visit.
 */
const shared = {
  version: 1,
  arrangements: [
    { value: "beside", label: "Heading beside the list" },
    { value: "above", label: "Heading above the list" },
  ],
  content,
  empty: (): z.infer<typeof content> => ({ heading: "", intro: "", count: "3" }),
  missing: ({ heading }: z.infer<typeof content>): Record<string, string> =>
    heading ? {} : { heading: "Add a heading." },
  images: () => [],
} as const;

export const featuredResearch = defineSection({
  ...shared,
  type: "featured-research",
  name: "Newest articles",
});

export const featuredDocuments = defineSection({
  ...shared,
  type: "featured-documents",
  name: "Newest PDFs",
});
