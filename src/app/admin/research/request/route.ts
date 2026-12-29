import { refuseUnlessOwner } from "@/lib/auth/owner-request";
import { command, type Reply } from "@/lib/research/commands";
import { runCommand } from "@/lib/research/run-command";

const status: Record<Reply["result"], number> = {
  done: 200,
  problems: 422,
  "saved-elsewhere": 409,
  "signed-out": 401,
  failed: 500,
};

const answer = (reply: Reply, code = status[reply.result]) => Response.json(reply, { status: code });

/**
 * Every change the owner makes to public research. It never redirects, so that an
 * editor whose session has ended keeps what was typed.
 */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessOwner(request);
  if (refusal) return refusal;

  const parsed = command.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    // Only the form for a new item has a field that is checked here.
    const title = parsed.error.issues.find(({ path }) => path[0] === "title");
    return title
      ? answer({ result: "problems", problems: { title: title.message } })
      : answer({ result: "failed", message: "It did not finish. Load the page again." }, 400);
  }
  return answer(await runCommand(parsed.data));
}
