import { z } from "zod";

/** What the browser and the server agree on about images. */

export const imageTypes = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
export type ImageType = (typeof imageTypes)[keyof typeof imageTypes];

/** The browser makes larger images smaller. In pixels, for the longer side. */
export const longestSide = 2000;
/** The storage service refuses more than this too. */
export const mostBytes = 5 * 1024 * 1024;

/** The name of a stored file: made by the server, never taken from the owner's file. */
export const fileName = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export const imageRequestAddress = "/admin/images/request";

export const imageRequest = z.discriminatedUnion("do", [
  z.object({ do: z.literal("start"), type: z.enum(imageTypes) }),
  z
    .object({
      do: z.literal("finish"),
      name: z.string().regex(fileName),
      alt: z.string().trim().max(500),
      decorative: z.boolean(),
    })
    .refine(({ alt, decorative }) => decorative || alt !== ""),
]);
export type ImageRequest = z.infer<typeof imageRequest>;

export type ImageReply =
  /** The browser sends the file straight to `address`, then asks to finish. */
  | { result: "ready"; address: string; name: string }
  | { result: "added"; id: string }
  | { result: "signed-out" }
  | { result: "failed"; message: string };
