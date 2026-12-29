import { z } from "zod";
import {
  emptyRichText,
  imagesIn,
  imageUse,
  isEmptyRichText,
  richText,
} from "@/lib/rich-text/schema";
import { defineSection, describeImage, missingDescriptions } from "../define";

const content = z.object({
  heading: z.string().trim().max(160),
  body: richText,
  image: imageUse.nullable(),
});

export const textImage = defineSection({
  type: "text-image",
  name: "Text with image",
  version: 1,
  arrangements: [
    { value: "image-right", label: "Image on the right" },
    { value: "image-left", label: "Image on the left" },
  ],
  content,
  empty: () => ({ heading: "", body: emptyRichText(), image: null }),
  missing: ({ heading, body, image }) => {
    const missing: Record<string, string> = {};
    if (!heading && isEmptyRichText(body)) missing.body = "Add a heading or some text.";
    else if (missingDescriptions(imagesIn(body))) missing.body = describeImage;
    if (!image) missing.image = "Choose an image.";
    else if (missingDescriptions([image])) missing.image = describeImage;
    return missing;
  },
  images: ({ body, image }) => [
    ...(image ? [image.mediaId] : []),
    ...imagesIn(body).map(({ mediaId }) => mediaId),
  ],
});
