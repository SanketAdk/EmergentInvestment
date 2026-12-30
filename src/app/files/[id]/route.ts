import { z } from "zod";
import { staffGate } from "@/lib/auth/session";
import { pdfFileName } from "@/lib/research/file-name";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

const headers = { "Cache-Control": "private, no-store" };
const linkSeconds = 60;

/**
 * Opens a private file, for anyone who may: a visitor for public research, an
 * investor for what is opened to them, the owner for everything. It looks up and
 * signs as the current user, so the database decides both times. Every refusal is
 * the same "not found", which says nothing about what exists.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const link = await findLink((await params).id);
  return link
    ? new Response(null, { status: 302, headers: { ...headers, Location: link } })
    : new Response("Not found", { status: 404, headers });
}

type Client = Awaited<ReturnType<typeof userClient>>;
type Found = { bucket: "private-pdfs" | "private-files"; path: string; saveAs?: string };

async function findLink(rawId: string): Promise<string | null> {
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return null;
  try {
    const client = await userClient();
    const file =
      (await livePdf(client, id.data)) ??
      (await image(client, id.data)) ??
      (await draftPdf(client, id.data));
    if (!file) return null;
    // Staff opening exclusive research leaves a record. Without it there is no link.
    const { step } = await staffGate();
    // It may be staff, so there might be something to record.
    if (step === "unavailable") return null;
    if (step === "ready") {
      const recorded = await client.rpc("record_file_opened", { opened: id.data });
      if (recorded.error) throw recorded.error;
    }
    // A PDF is always sent as a download, never shown in the tab. A browser that
    // shows one fetches it in pieces, and Supabase checks the link for every
    // piece, so pages would be missing after 60 seconds. A download is one
    // request, checked once at its start, however long it takes. It is also the
    // only way to give the file a readable name.
    const signed = await client.storage
      .from(file.bucket)
      .createSignedUrl(file.path, linkSeconds, file.saveAs ? { download: file.saveAs } : undefined);
    if (signed.error) throw signed.error;
    return signed.data.signedUrl;
  } catch (error) {
    console.error("A file was not opened:", safeReason(error));
    return null;
  }
}

/** By the id of the item, so that a link stays the same when the PDF is replaced. */
async function livePdf(client: Client, id: string): Promise<Found | null> {
  const { data, error } = await client
    .from("publications")
    .select("title, file_path")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data?.file_path
    ? { bucket: "private-pdfs", path: data.file_path, saveAs: pdfFileName(data.title) }
    : null;
}

async function image(client: Client, id: string): Promise<Found | null> {
  const { data, error } = await client.from("media").select("path").eq("id", id).maybeSingle();
  if (error) throw error;
  return data && { bucket: "private-files", path: data.path };
}

/** One uploaded PDF, by its own id, for the owner while editing. */
async function draftPdf(client: Client, id: string): Promise<Found | null> {
  if ((await staffGate()).step !== "ready") return null;
  const { data, error } = await client
    .from("pdf_files")
    .select("path, publications(title)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data && {
    bucket: "private-pdfs",
    path: data.path,
    saveAs: pdfFileName(data.publications?.title ?? ""),
  };
}
