import { isIP } from "node:net";

/**
 * The visitor's address, or null. Vercel overwrites x-forwarded-for, so it
 * cannot be faked there. On any other host the proxy in front must do the same.
 * The last entry is used: it is the one added nearest to us.
 */
export function visitorAddress(headers: Pick<Headers, "get">): string | null {
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const address = last.replace(/^::ffff:(?=\d+\.)/i, "");
  return isIP(address) ? address : null;
}
