import { randomBytes } from "node:crypto";
import { PDFDocument } from "@cantoo/pdf-lib";
import { type Mark, markPages } from "./mark";
import { PdfRefused } from "./refused";

/**
 * One marked copy of a PDF, locked with a password. Real AES-256: without the
 * password nothing in it can be read. Everything happens in memory.
 *
 * Printing and screen readers are allowed. Copying text and changing the file are
 * not, but that is only a request: a PDF program may ignore it.
 */
export async function makeCopy(original: Uint8Array, mark: Mark, password: string): Promise<Uint8Array> {
  if (password.length < 16) throw new Error("A copy needs a real password");
  requireComplete(original);
  const doc = await open(original);
  try {
    if (doc.getPageCount() === 0) throw new PdfRefused("damaged");
    markPages(doc, mark);
  } catch {
    // The list of pages, or a part of one, is missing or is something else.
    throw new PdfRefused("damaged");
  }
  doc.encrypt({
    userPassword: password,
    // Nobody needs this one, so nobody gets it.
    ownerPassword: randomBytes(24).toString("base64url"),
    permissions: { printing: "highResolution", contentAccessibility: true },
  });
  const copy = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  // Never hand out a file that came out open, whatever went wrong.
  if (!endOf(copy).includes("/Encrypt")) throw new Error("A copy was not locked");
  return copy;
}

const endOf = (bytes: Uint8Array): string =>
  Buffer.from(bytes.subarray(Math.max(0, bytes.length - 2048))).toString("latin1");

/**
 * A complete PDF ends with the place of its table, and the table is there. The
 * library repairs a file that was cut off, and says nothing about missing pages.
 */
function requireComplete(bytes: Uint8Array): void {
  const place = /startxref\s+(\d+)\s+%%EOF(?![\s\S]*startxref)/.exec(endOf(bytes))?.[1];
  const table = place && Buffer.from(bytes.subarray(Number(place), Number(place) + 40)).toString("latin1");
  if (!table || !/^\s*(xref|\d+\s+\d+\s+obj)/.test(table)) throw new PdfRefused("damaged");
}

async function open(original: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(original, {
      updateMetadata: false,
      throwOnInvalidObject: true,
      // How much to read before other requests get a turn.
      parseSpeed: 1500,
    });
  } catch {
    const isLocked = await PDFDocument.load(original, { ignoreEncryption: true, updateMetadata: false })
      .then((doc) => doc.isEncrypted)
      .catch(() => false);
    throw new PdfRefused(isLocked ? "locked" : "damaged");
  }
}
