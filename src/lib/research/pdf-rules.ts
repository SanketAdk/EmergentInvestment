import { z } from "zod";

/** What the browser and the server agree on about PDFs. */

/** The storage service refuses more than this too. */
export const mostPdfBytes = 50 * 1024 * 1024;

/** For exclusive research: our server makes a copy of it for each investor. The database has the same limit. */
export const mostExclusivePdfBytes = 20 * 1024 * 1024;

export const mostBytesIn = (area: "public" | "exclusive"): number =>
  area === "exclusive" ? mostExclusivePdfBytes : mostPdfBytes;

/** Such as "20 MB", as in the limits above. */
export const limitText = (area: "public" | "exclusive"): string =>
  `${mostBytesIn(area) / 1024 / 1024} MB`;

/** Of the 1 GB in the plan. From here on the owner is warned. */
export const warnFromBytes = 800_000_000;

/** The name of a stored file: made by the server, never taken from the owner's file. */
export const pdfPath = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$/;

export const pdfRequest = z.discriminatedUnion("do", [
  z.object({ do: z.literal("start"), item: z.uuid() }),
  z.object({
    do: z.literal("finish"),
    item: z.uuid(),
    path: z.string().regex(pdfPath),
    /** The name on the owner's computer. Shown to the owner only. */
    name: z.string().trim().min(1).transform((name) => [...name].slice(0, 200).join("")),
  }),
]);
export type PdfRequest = z.input<typeof pdfRequest>;

export type PdfFile = { id: string; name: string; bytes: number };

export type PdfReply =
  /** The browser sends the file straight to `address`, then asks to finish. */
  | { result: "ready"; address: string; path: string }
  /** `note` is something to know about this file, such as that it is signed. */
  | { result: "added"; file: PdfFile; note?: string }
  | { result: "signed-out" }
  /** This file can never be used. Sending it again does not help. */
  | { result: "refused"; message: string }
  | { result: "failed"; message: string };

/** Such as "2.4 MB". */
export const megabytes = (bytes: number): string =>
  `${(bytes / 1_000_000).toLocaleString("en-GB", { maximumFractionDigits: bytes < 10_000_000 ? 1 : 0 })} MB`;

/** Whether these first bytes are those of a PDF. */
export const startsLikePdf = (bytes: Uint8Array): boolean =>
  new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
