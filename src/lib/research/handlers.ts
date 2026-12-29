import "server-only";
import { after } from "next/server";
import { refuseUnlessOwner } from "@/lib/auth/owner-request";
import type { Area } from "./area";
import { cleanUpPdfs } from "./clean-up-pdfs";
import { command, type Reply } from "./commands";
import { type PdfReply, pdfRequest } from "./pdf-rules";
import { runPdfRequest } from "./pdf-upload";
import { runCommand } from "./run-command";

/*
 * The request handlers of both research areas. They never redirect, so that an
 * editor whose session has ended keeps what was typed. The area comes from the
 * address of the handler and never from the request.
 */

const commandStatus: Record<Reply["result"], number> = {
  done: 200,
  problems: 422,
  "saved-elsewhere": 409,
  "signed-out": 401,
  failed: 500,
};

const answer = (reply: Reply, code = commandStatus[reply.result]) =>
  Response.json(reply, { status: code });

/** Every change the owner makes to research. */
export const commandHandler =
  (area: Area) =>
  async (request: Request): Promise<Response> => {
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
    return answer(await runCommand(area, parsed.data));
  };

const uploadStatus: Record<PdfReply["result"], number> = {
  ready: 200,
  added: 200,
  "signed-out": 401,
  refused: 422,
  failed: 500,
};

/** Before and after an upload. The PDF itself never passes through here. */
export const uploadHandler =
  (area: Area) =>
  async (request: Request): Promise<Response> => {
    const refusal = await refuseUnlessOwner(request);
    if (refusal) return refusal;

    const parsed = pdfRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      const reply: PdfReply = { result: "failed", message: "The PDF was not added. Try again." };
      return Response.json(reply, { status: 400 });
    }
    const reply = await runPdfRequest(area, parsed.data);
    // Old uploads that nothing uses go when a new one comes. The owner does not wait.
    if (reply.result === "added") after(cleanUpPdfs);
    return Response.json(reply, { status: uploadStatus[reply.result] });
  };
