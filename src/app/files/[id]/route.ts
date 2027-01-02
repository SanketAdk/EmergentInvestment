import { after } from "next/server";
import { z } from "zod";
import { staffGate } from "@/lib/auth/session";
import { copyForInvestor } from "@/lib/pdf-copies/give";
import { attachment, canSendMore, inPieces } from "@/lib/pdf-copies/send";
import { portalPath } from "@/lib/research/area";
import { pdfFileName } from "@/lib/research/file-name";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { countDownload } from "@/lib/traffic/count";

const headers = { "Cache-Control": "private, no-store" };
const linkSeconds = 60;

/** Sending a copy to a slow phone counts too. The most that the free plan of Vercel allows. */
export const maxDuration = 300;

type Props = { params: Promise<{ id: string }> };

/**
 * Opens a private file, for anyone who may: a visitor for public research, an
 * investor for what is opened to them, the owner for everything. It looks up and
 * signs as the current user, so the database decides both times. Every refusal is
 * the same "not found", which says nothing about what exists.
 *
 * The PDF of an exclusive item is different: an investor gets no link, but a copy
 * made for them, with their name on it and locked with a password.
 */
export async function GET(request: Request, { params }: Props): Promise<Response> {
  const { id } = await params;
  const found = await find(id);
  if (!found) return notFound();
  if (found.kind === "copy") return giveCopy(request, found);
  if (found.isDownload) count(request, found.id);
  return new Response(null, { status: 302, headers: { ...headers, Location: found.link } });
}

/** Only asks whether the file is there. It must not make a copy, which would count as one. */
export async function HEAD(_request: Request, { params }: Props): Promise<Response> {
  const found = await find((await params).id);
  if (!found) return new Response(null, { status: 404, headers });
  return found.kind === "copy"
    ? new Response(null, { status: 200, headers: { ...headers, "Content-Type": "application/pdf" } })
    : new Response(null, { status: 302, headers: { ...headers, Location: found.link } });
}

const notFound = () => new Response("Not found", { status: 404, headers });

/** Only a number for the dashboard, so nobody waits for it. */
function count(request: Request, id: string): void {
  const visitor = {
    address: visitorAddress(request.headers),
    userAgent: request.headers.get("user-agent"),
  };
  after(() => countDownload(id, visitor));
}

async function giveCopy(request: Request, { id, slug, title }: CopyOf): Promise<Response> {
  const answer = canSendMore()
    ? await copyForInvestor(await userClient(), id, request.signal)
    : ({ problem: "busy" } as const);
  if (answer === "not theirs") return notFound();
  if ("problem" in answer) {
    // Back to the page of the item, which says what went wrong.
    const page = `${portalPath(slug)}?copy=${answer.problem}`;
    return new Response(null, { status: 303, headers: { ...headers, Location: page } });
  }
  count(request, id);
  return new Response(inPieces(answer.copy), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Length": String(answer.copy.length),
      "Content-Disposition": attachment(pdfFileName(title)),
      "X-Content-Type-Options": "nosniff",
      // A second request would make another copy, and not the rest of this one.
      "Accept-Ranges": "none",
    },
  });
}

type Client = Awaited<ReturnType<typeof userClient>>;
type CopyOf = { kind: "copy"; id: string; slug: string; title: string };
type Link = { kind: "link"; id: string; link: string; isDownload: boolean };
type Found = { bucket: "private-pdfs" | "private-files"; path: string; saveAs?: string };
type LivePdf = Found & { slug: string; title: string; isExclusive: boolean };

async function find(rawId: string): Promise<CopyOf | Link | null> {
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return null;
  try {
    const client = await userClient();
    const published = await livePdf(client, id.data);
    const file =
      published ??
      (await image(client, id.data)) ??
      (await draftPdf(client, id.data));
    if (!file) return null;
    // Staff opening exclusive research leaves a record. Without it there is no link.
    const { step } = await staffGate();
    // It may be staff, so there might be something to record.
    if (step === "unavailable") return null;
    if (published?.isExclusive && step !== "ready") {
      return { kind: "copy", id: id.data, slug: published.slug, title: published.title };
    }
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
    return {
      kind: "link",
      id: id.data,
      link: signed.data.signedUrl,
      // A reader, and not staff, gets the PDF of an item.
      isDownload: published !== null && step !== "ready",
    };
  } catch (error) {
    console.error("A file was not opened:", safeReason(error));
    return null;
  }
}

/** By the id of the item, so that a link stays the same when the PDF is replaced. */
async function livePdf(client: Client, id: string): Promise<LivePdf | null> {
  const { data, error } = await client
    .from("publications")
    .select("slug, title, visibility, file_path")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data?.file_path
    ? {
        bucket: "private-pdfs",
        path: data.file_path,
        saveAs: pdfFileName(data.title),
        slug: data.slug,
        title: data.title,
        isExclusive: data.visibility !== "public",
      }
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
