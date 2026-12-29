import { z } from "zod";
import { ownerGate } from "@/lib/auth/session";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

const headers = { "Cache-Control": "private, no-store" };
const linkSeconds = 60;

/**
 * Opens a private file. Only the owner for now: stage 6 adds investors and PDFs.
 * It looks up and signs as the current user, so the database decides too. Every
 * refusal is the same "not found", which says nothing about what exists.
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

async function findLink(rawId: string): Promise<string | null> {
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return null;
  try {
    if ((await ownerGate()).step !== "ready") return null;
    const client = await userClient();
    const { data, error } = await client
      .from("media")
      .select("path")
      .eq("id", id.data)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const signed = await client.storage
      .from("private-files")
      .createSignedUrl(data.path, linkSeconds);
    if (signed.error) throw signed.error;
    return signed.data.signedUrl;
  } catch (error) {
    console.error("A file was not opened:", safeReason(error));
    return null;
  }
}
