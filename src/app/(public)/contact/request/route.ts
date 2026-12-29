import { after } from "next/server";
import { z } from "zod";
import { messageKey } from "@/lib/auth/throttle";
import { emailOwner } from "@/lib/contact/email";
import { checkMessage, type ContactReply, trapField } from "@/lib/contact/message";
import { isFromThisSite } from "@/lib/from-this-site";
import { safeReason } from "@/lib/supabase/safe-reason";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { visitorClient } from "@/lib/supabase/visitor-client";

const mostBytes = 60_000;
const answer = (reply: ContactReply, status: number) =>
  Response.json(reply, { status, headers: { "Cache-Control": "no-store" } });

/**
 * PUBLIC on purpose: anyone may send a message, and nobody but the owner can
 * read one. It is saved as a visitor by one function of the database, which also
 * holds the limits. The secret key is not used.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isFromThisSite(request)) return answer({ result: "failed" }, 403);
  // Before anything is read. The length can be left out, so the text is counted as well.
  if (Number(request.headers.get("content-length")) > mostBytes) {
    return answer({ result: "failed" }, 400);
  }
  const text = await request.text().catch(() => "");
  if (!text || new TextEncoder().encode(text).length > mostBytes) {
    return answer({ result: "failed" }, 400);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return answer({ result: "failed" }, 400);
  }

  // The same answer as for a person, so that the program learns nothing.
  const trap = z.object({ [trapField]: z.string().min(1) }).safeParse(raw);
  if (trap.success) return answer({ result: "sent" }, 200);

  const checked = checkMessage(raw);
  if ("problems" in checked) return answer({ result: "problems", problems: checked.problems }, 422);
  const { message } = checked;
  try {
    const { data, error } = await visitorClient().rpc("send_message", {
      ip_hash: messageKey(visitorAddress(request.headers)),
      sender_name: message.name,
      sender_email: message.email,
      message_subject: message.subject,
      message_body: message.message,
    });
    if (error) throw error;
    if (!data) return answer({ result: "too-many" }, 429);
  } catch (error) {
    console.error("A message was not saved:", safeReason(error));
    return answer({ result: "failed" }, 503);
  }
  // It is saved, whatever happens to the email. The visitor does not wait for it.
  after(() => emailOwner(message));
  return answer({ result: "sent" }, 200);
}
