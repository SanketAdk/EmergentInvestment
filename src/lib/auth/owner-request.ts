import "server-only";
import { isFromThisSite } from "@/lib/from-this-site";
import { ownerGate } from "./session";

/**
 * For a route handler that only the owner's screens call. Answers the refusal, or
 * null when the owner may go on. It never redirects, so that a screen whose
 * session has ended keeps what was typed.
 */
export async function refuseUnlessOwner(request: Request): Promise<Response | null> {
  const refuse = (status: number, message: string) =>
    Response.json({ result: "failed", message }, { status });
  if (!isFromThisSite(request)) return refuse(403, "Refused.");
  const gate = await ownerGate();
  if (gate.step === "unavailable") {
    return refuse(503, "This is not available right now. Try again later.");
  }
  return gate.step === "ready" ? null : Response.json({ result: "signed-out" }, { status: 401 });
}
