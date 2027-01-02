import { listAuthenticators, passCode } from "@/lib/auth/authenticator";
import { messages } from "@/lib/auth/messages";
import { staffGate } from "@/lib/auth/session";
import { refuseUnlessStaff } from "@/lib/auth/staff-request";
import {
  changePdfPassword,
  copyProblem,
  createPdfPassword,
  readPdfPassword,
} from "@/lib/pdf-copies/staff";
import {
  type PasswordReply,
  type PasswordRequest,
  passwordRequest,
} from "@/lib/pdf-copies/password-requests";
import { safeReason } from "@/lib/supabase/safe-reason";

const failed = (message: string): PasswordReply => ({ result: "failed", message });
const tryAgain = failed("It did not finish. Check your connection and try again.");
const texts = {
  "no-password": "This PDF has no password yet. Load this page again.",
  gone: "This item no longer exists, or it is public now.",
  failed: "It did not finish. Check your connection and try again.",
} as const;

/**
 * The password of an exclusive PDF, for any active staff. A request handler and
 * not a server action, as for the editor around it: see refuseUnlessStaff(). The
 * password is only in the answer to "show" and "copy", and the database records
 * each of them before it gives the password out.
 */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessStaff(request);
  if (refusal) return refusal;
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordRequest.safeParse(body);
  if (!parsed.success) {
    const isCode = (body as { do?: unknown } | null)?.do === "code";
    return answer(
      isCode ? { result: "wrong-code", message: "Enter the 6 digits from your app." } : tryAgain,
      400,
    );
  }
  try {
    return answer(await run(parsed.data));
  } catch (error) {
    console.error("A request about a PDF password failed:", safeReason(error));
    return answer(tryAgain, 500);
  }
}

const answer = (reply: PasswordReply, status = reply.result === "done" ? 200 : 422) =>
  Response.json(reply, { status, headers: { "Cache-Control": "private, no-store" } });

async function run(request: PasswordRequest): Promise<PasswordReply> {
  switch (request.do) {
    case "create": {
      const problem = await copyProblem(request.file);
      if (problem) return failed(problem);
      return (await createPdfPassword(request.item)) ? { result: "done" } : tryAgain;
    }
    case "show":
    case "copy": {
      const read = await readPdfPassword(request.item, request.do === "show" ? "shown" : "copied");
      if ("password" in read) return { result: "done", password: read.password };
      return read.failure === "needs-code" ? { result: "needs-code" } : failed(texts[read.failure]);
    }
    case "change": {
      const changed = await changePdfPassword(request.item);
      if (changed === "changed") return { result: "done" };
      return changed === "needs-code" ? { result: "needs-code" } : failed(texts[changed]);
    }
    case "code":
      return pass(request.code);
  }
}

async function pass(code: string): Promise<PasswordReply> {
  const gate = await staffGate();
  if (gate.step !== "ready") return { result: "signed-out" };
  const ids = (await listAuthenticators()).map(({ id }) => id);
  const result = await passCode(gate.caller, ids, code);
  if (result === "ok") return { result: "done" };
  return result === "incorrect"
    ? { result: "wrong-code", message: messages.wrongCode }
    : failed(messages[result]);
}
