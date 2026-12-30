import { z } from "zod";
import { emptyRichText, imagesIn, isEmptyRichText, richText } from "@/lib/rich-text/schema";
import { defineSection, describeImage, missingDescriptions } from "../define";

const content = z.object({
  heading: z.string().trim().max(160),
  body: richText,
});

export const text = defineSection({
  type: "text",
  name: "Text",
  version: 1,
  arrangements: [
    { value: "above", label: "Heading above the text" },
    { value: "beside", label: "Heading beside the text" },
    { value: "wide", label: "Full width, for wide tables" },
  ],
  content,
  empty: () => ({ heading: "", body: emptyRichText() }),
  missing: ({ heading, body }) => {
    const missing: Record<string, string> = {};
    if (!heading && isEmptyRichText(body)) missing.body = "Add a heading or some text.";
    else if (missingDescriptions(imagesIn(body))) missing.body = describeImage;
    return missing;
  },
  images: ({ body }) => imagesIn(body).map(({ mediaId }) => mediaId),
});

/** The place name of the first text on a page. The menu links to it: /#about. */
export const aboutPlace = "about";
