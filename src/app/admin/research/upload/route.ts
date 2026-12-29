import { after } from "next/server";
import { refuseUnlessOwner } from "@/lib/auth/owner-request";
import { cleanUpPdfs } from "@/lib/research/clean-up-pdfs";
import { type PdfReply, pdfRequest } from "@/lib/research/pdf-rules";
import { runPdfRequest } from "@/lib/research/pdf-upload";

const status: Record<PdfReply["result"], number> = {
  ready: 200,
  added: 200,
  "signed-out": 401,
  refused: 422,
  failed: 500,
};

/** Before and after an upload. The PDF itself never passes through here. */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessOwner(request);
  if (refusal) return refusal;

  const parsed = pdfRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const reply: PdfReply = { result: "failed", message: "The PDF was not added. Try again." };
    return Response.json(reply, { status: 400 });
  }
  const reply = await runPdfRequest(parsed.data);
  // Old uploads that nothing uses go when a new one comes. The owner does not wait.
  if (reply.result === "added") after(cleanUpPdfs);
  return Response.json(reply, { status: status[reply.result] });
}
