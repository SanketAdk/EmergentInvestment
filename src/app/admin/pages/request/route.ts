import { ownerGate } from "@/lib/auth/session";
import { command, type Reply } from "@/lib/pages/commands";
import { runCommand } from "@/lib/pages/run-command";

const status: Record<Reply["result"], number> = {
  done: 200,
  problems: 422,
  "saved-elsewhere": 409,
  "signed-out": 401,
  failed: 500,
};

const answer = (reply: Reply, code = status[reply.result]) => Response.json(reply, { status: code });

/** Next.js checks this by itself for server actions, but not for a route like this one. */
function isFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === host;
}

/**
 * Every change the owner makes to a page. It never redirects, so that an editor
 * whose session has ended keeps what was typed.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isFromThisSite(request)) return answer({ result: "failed", message: "Refused." }, 403);

  const gate = await ownerGate();
  if (gate.step === "unavailable") {
    return answer(
      { result: "failed", message: "This is not available right now. Try again later." },
      503,
    );
  }
  if (gate.step !== "ready") return answer({ result: "signed-out" });

  const parsed = command.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const problems: Record<string, string> = {};
    for (const issue of parsed.error.issues) problems[String(issue.path[0])] ??= issue.message;
    // Only the form for a new page has fields that are checked here.
    return problems.title
      ? answer({ result: "problems", problems })
      : answer({ result: "failed", message: "It did not finish. Load the page again." }, 400);
  }
  return answer(await runCommand(parsed.data));
}
