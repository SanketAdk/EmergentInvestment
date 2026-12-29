import "server-only";
import { ownerGate } from "./session";

/** Next.js checks this by itself for server actions, but not for a route handler. */
function isFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === host;
}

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
