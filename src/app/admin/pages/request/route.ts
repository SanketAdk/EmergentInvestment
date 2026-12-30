import { refuseUnlessStaff } from "@/lib/auth/staff-request";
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

/**
 * Every change the owner makes to a page. It never redirects, so that an editor
 * whose session has ended keeps what was typed.
 */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessStaff(request);
  if (refusal) return refusal;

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
