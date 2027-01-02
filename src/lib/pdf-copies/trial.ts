import "server-only";
import { isTooLarge } from "./problems";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { makeCopy } from "./copy";
import { newPdfPassword } from "./password";
import { Busy, inTurn } from "./queue";
import { PdfRefused, type Refusal } from "./refused";

/** More than this keeps everybody else waiting too long. */
export const slowestCopyMs = 10_000;

const longName = "TEST श्रीकृष्ण क्षेत्री, a long name as an example";

/** Makes a copy and throws it away, to find out now whether it works. */
export async function trialCopy(
  original: Uint8Array,
  slowest = slowestCopyMs,
): Promise<{ refused: Refusal } | { signed: boolean }> {
  const since = performance.now();
  try {
    await makeCopy(original, { name: longName, date: "1 January 2000", number: "TEST-TEST" }, newPdfPassword());
  } catch (error) {
    if (error instanceof PdfRefused) return { refused: error.reason };
    throw error;
  }
  if (performance.now() - since > slowest) return { refused: "slow" };
  // Every signature says which bytes of the file it covers, and never in a packed part.
  return { signed: Buffer.from(original.buffer, original.byteOffset, original.length).includes("/ByteRange") };
}

/** The same for a stored file, read as the signed-in staff. It takes its turn with the copies for investors. */
export async function tryStoredPdf(
  path: string,
  bytes: number,
): Promise<{ refused: Refusal | "busy" } | { signed: boolean }> {
  if (isTooLarge(bytes)) return { refused: "large" };
  const client = await userClient();
  try {
    return await inTurn(async () => {
      const { data, error } = await client.storage
        .from("private-pdfs")
        .download(path, {}, { signal: AbortSignal.timeout(60_000) });
      if (error) throw error;
      return trialCopy(new Uint8Array(await data.arrayBuffer()));
    });
  } catch (error) {
    if (error instanceof Busy) return { refused: "busy" };
    console.error("A trial copy failed:", safeReason(error));
    throw error;
  }
}
