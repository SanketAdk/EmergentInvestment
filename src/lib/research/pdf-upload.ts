import "server-only";
import { randomUUID } from "node:crypto";
import { createPdfPassword } from "@/lib/pdf-copies/staff";
import { refusalTexts, signedNote } from "@/lib/pdf-copies/problems";
import { tryStoredPdf } from "@/lib/pdf-copies/trial";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import type { Area } from "./area";
import { firstBytes } from "./first-bytes";
import { limitText, mostBytesIn, type PdfReply, type pdfRequest, startsLikePdf } from "./pdf-rules";
import { findItem } from "./read";
import type { z } from "zod";

type Request = z.output<typeof pdfRequest>;

const again = "The PDF was not added. Check your connection and try again.";

/** Adds a PDF to an item as the signed-in owner. The caller has already been confirmed. */
export async function runPdfRequest(area: Area, request: Request): Promise<PdfReply> {
  try {
    if (!(await findItem(area, request.item))) {
      return { result: "refused", message: "This item no longer exists." };
    }
    return request.do === "start" ? await start() : await finish(area, request);
  } catch (error) {
    console.error("A PDF request failed:", safeReason(error));
    return { result: "failed", message: again };
  }
}

/** One address, for one new file. It cannot replace a file that is there. */
async function start(): Promise<PdfReply> {
  const path = `${randomUUID()}.pdf`;
  const { data, error } = await (await userClient()).storage
    .from("private-pdfs")
    .createSignedUploadUrl(path);
  if (error) throw error;
  return { result: "ready", address: data.signedUrl, path };
}

/** Checks the file that arrived. Only then can an item use it. */
async function finish(
  area: Area,
  { item, path, name }: Extract<Request, { do: "finish" }>,
): Promise<PdfReply> {
  const client = await userClient();
  // The answer to an earlier try may have been lost on the way.
  const before = await client
    .from("pdf_files")
    .select("id, name, size_bytes")
    .eq("path", path)
    .eq("publication_id", item)
    .maybeSingle();
  if (before.error) throw before.error;
  if (before.data) return added(before.data);

  const files = client.storage.from("private-pdfs");
  const { data: info, error } = await files.info(path);
  if (error) throw error;
  const bytes = info.size ?? 0;
  let problem =
    bytes > mostBytesIn(area)
      ? `This PDF is larger than ${limitText(area)}. Make it smaller and choose it again.`
      : bytes === 0 || !startsLikePdf(await startOf(path))
        ? "This file is not a PDF. Choose another one."
        : null;
  let note: string | undefined;
  if (!problem && area === "exclusive") {
    const tried = await tryStoredPdf(path, bytes);
    if ("signed" in tried) note = tried.signed ? signedNote : undefined;
    // The file may be fine. "Try again" does not send it a second time.
    else if (tried.refused === "busy") return { result: "failed", message: refusalTexts.busy };
    else problem = refusalTexts[tried.refused];
  }
  if (problem) {
    const removed = await files.remove([path]);
    // Then the clean-up finds it later.
    if (removed.error) console.error("A bad file was not removed:", safeReason(removed.error));
    return { result: "refused", message: problem };
  }

  const row = await client
    .from("pdf_files")
    .insert({
      publication_id: item,
      path,
      name,
      size_bytes: bytes,
      ...(area === "exclusive" ? { copy_tried_at: new Date().toISOString() } : {}),
    })
    .select("id, name, size_bytes")
    .single();
  if (row.error) throw row.error;
  // The first password comes by itself. If that fails, the editor has a button for it.
  if (area === "exclusive") await createPdfPassword(item);
  return { ...added(row.data), note };
}

const added = (row: { id: string; name: string; size_bytes: number }) => ({
  result: "added" as const,
  file: { id: row.id, name: row.name, bytes: row.size_bytes },
});

async function startOf(path: string): Promise<Uint8Array> {
  const signed = await (await userClient()).storage.from("private-pdfs").createSignedUrl(path, 60);
  if (signed.error) throw signed.error;
  return firstBytes(signed.data.signedUrl);
}
