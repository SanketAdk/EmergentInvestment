import "server-only";
import { randomUUID } from "node:crypto";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { mostPdfBytes, type PdfReply, type pdfRequest, startsLikePdf } from "./pdf-rules";
import { findItem } from "./read";
import type { z } from "zod";

type Request = z.output<typeof pdfRequest>;

const again = "The PDF was not added. Check your connection and try again.";

/** Adds a PDF to an item as the signed-in owner. The caller has already been confirmed. */
export async function runPdfRequest(request: Request): Promise<PdfReply> {
  try {
    if (!(await findItem(request.item))) {
      return { result: "refused", message: "This item no longer exists." };
    }
    return request.do === "start" ? await start() : await finish(request);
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
async function finish({
  item,
  path,
  name,
}: Extract<Request, { do: "finish" }>): Promise<PdfReply> {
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
  const problem =
    bytes > mostPdfBytes
      ? "This PDF is larger than 50 MB. Make it smaller and choose it again."
      : bytes === 0 || !startsLikePdf(await firstBytes(path))
        ? "This file is not a PDF. Choose another one."
        : null;
  if (problem) {
    const removed = await files.remove([path]);
    // Then the clean-up finds it later.
    if (removed.error) console.error("A bad file was not removed:", safeReason(removed.error));
    return { result: "refused", message: problem };
  }

  const row = await client
    .from("pdf_files")
    .insert({ publication_id: item, path, name, size_bytes: bytes })
    .select("id, name, size_bytes")
    .single();
  if (row.error) throw row.error;
  return added(row.data);
}

const added = (row: { id: string; name: string; size_bytes: number }): PdfReply => ({
  result: "added",
  file: { id: row.id, name: row.name, bytes: row.size_bytes },
});

/** Never the whole file: it may be 50 MB, and the server has little memory. */
async function firstBytes(path: string): Promise<Uint8Array> {
  const signed = await (await userClient()).storage.from("private-pdfs").createSignedUrl(path, 60);
  if (signed.error) throw signed.error;
  const response = await fetch(signed.data.signedUrl, {
    headers: { Range: "bytes=0-1023" },
    cache: "no-store",
  });
  if (!response.ok || !response.body) throw new Error("The start of a PDF was not read.");
  const reader = response.body.getReader();
  let found = new Uint8Array();
  while (found.length < 5) {
    const { done, value } = await reader.read();
    if (done) break;
    const longer = new Uint8Array(found.length + value.length);
    longer.set(found);
    longer.set(value, found.length);
    found = longer;
  }
  await reader.cancel();
  return found;
}
