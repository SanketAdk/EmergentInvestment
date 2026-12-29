import { z } from "zod";
import { defineSection } from "../define";

export const mostPrinciples = 12;

const content = z.object({
  heading: z.string().trim().max(160),
  items: z
    .array(z.object({ title: z.string().trim().max(120), text: z.string().trim().max(600) }))
    .max(mostPrinciples),
});

export const principles = defineSection({
  type: "principles",
  name: "List of principles",
  version: 1,
  arrangements: [
    { value: "one", label: "One column" },
    { value: "two", label: "Two columns" },
    { value: "three", label: "Three columns" },
  ],
  content,
  empty: () => ({ heading: "", items: [] }),
  missing: ({ items }): Record<string, string> => {
    if (items.length === 0) return { items: "Add at least one principle." };
    return items.some(({ title }) => !title) ? { items: "Give every principle a title." } : {};
  },
  images: () => [],
});
