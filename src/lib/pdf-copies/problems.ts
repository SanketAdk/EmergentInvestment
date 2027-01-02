import { mostBytesIn, limitText } from "@/lib/research/pdf-rules";
import type { Refusal } from "./refused";

/** Why an investor got no copy. In the address of the page that says so. */
export const copyProblems = {
  failed: "Your copy could not be made. Try again, or contact us.",
  busy: "Many copies are being made right now. Try again in a minute.",
  running: "Your last copy is still being made. Wait a minute, then try again.",
  limit: "You have made many copies. Try again later: up to 10 in an hour and 30 in a day.",
  password: "This PDF is not ready to download yet. Contact us.",
} as const;
export type CopyProblem = keyof typeof copyProblems;

export const isCopyProblem = (value: unknown): value is CopyProblem =>
  typeof value === "string" && Object.hasOwn(copyProblems, value);

/** For investors, beside the link. */
export const copyNote = "This PDF needs a password. Ask us for it. Your name is on every page of your copy.";

/** For staff, about a file that cannot be used for exclusive research. */
export const refusalTexts: Record<Refusal | "busy", string> = {
  locked: "This PDF is locked. Remove its password first, then choose it again.",
  damaged: "This PDF is damaged or not complete. Save it again with the program that made it, then choose it again.",
  slow: "This PDF is too complicated: making a copy for an investor takes more than 10 seconds. Print it to a new PDF, or split it.",
  large: `This PDF is larger than ${limitText("exclusive")}, the limit for exclusive research. Make it smaller and choose it again.`,
  busy: "The server is busy making copies. Try again in a minute.",
};

export const signedNote =
  "This PDF is signed. The mark on each investor’s copy breaks the signature there. Your original stays signed.";

export const isTooLarge = (bytes: number): boolean => bytes > mostBytesIn("exclusive");
