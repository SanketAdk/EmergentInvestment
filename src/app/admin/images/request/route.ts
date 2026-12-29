import { after } from "next/server";
import { refuseUnlessOwner } from "@/lib/auth/owner-request";
import { cleanUpImages } from "@/lib/images/clean-up";
import { type ImageReply, imageRequest } from "@/lib/images/rules";
import { runImageRequest } from "@/lib/images/upload";

const status: Record<ImageReply["result"], number> = {
  ready: 200,
  added: 200,
  "signed-out": 401,
  failed: 500,
};

/** Before and after an upload. The file itself never passes through here. */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessOwner(request);
  if (refusal) return refusal;

  const parsed = imageRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const reply: ImageReply = { result: "failed", message: "The image was not added. Try again." };
    return Response.json(reply, { status: 400 });
  }
  const reply = await runImageRequest(parsed.data);
  // Old uploads that nothing uses go when a new one comes. The owner does not wait.
  if (reply.result === "added") after(cleanUpImages);
  return Response.json(reply, { status: status[reply.result] });
}
