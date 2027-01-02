import "server-only";
import { formatFullDate } from "@/lib/research-list";
import { dayInKathmandu } from "@/lib/research/dates";
import { safeReason } from "@/lib/supabase/safe-reason";
import { finishCopy, type StartedCopy, takeCopy } from "@/lib/supabase/secret";
import type { userClient } from "@/lib/supabase/user-client";
import { makeCopy } from "./copy";
import { openPassword } from "./password";
import type { CopyProblem } from "./problems";
import { Busy, inTurn } from "./queue";

type Client = Awaited<ReturnType<typeof userClient>>;
type Answer = { copy: Uint8Array } | { problem: CopyProblem } | "not theirs";

/** From start_pdf_copy() in the database. */
const problems: Record<string, CopyProblem | undefined> = {
  EI428: "password",
  EI423: "running",
  EI429: "limit",
};
const notTheirs = new Set(["EI404", "42501"]);

/**
 * A copy of one exclusive PDF for the signed-in investor, or why there is none.
 * The database decides as that person, writes the record first and sets the
 * limits. If any step fails there is no file at all, and never the original.
 */
export async function copyForInvestor(client: Client, item: string, signal: AbortSignal): Promise<Answer> {
  try {
    return await inTurn(async () => {
      // They closed the page while waiting. Nothing was recorded yet.
      if (signal.aborted) return { problem: "failed" };
      const started = await startCopy(client, item);
      if (!("id" in started)) return started.answer;
      const copy = await make(started);
      const noted = await finishCopy(started, copy !== null);
      return copy && noted ? { copy } : { problem: "failed" };
    });
  } catch (error) {
    if (error instanceof Busy) return { problem: "busy" };
    console.error("A copy was not made:", safeReason(error));
    return { problem: "failed" };
  }
}

async function startCopy(client: Client, item: string): Promise<StartedCopy | { answer: Answer }> {
  const { data, error } = await client.rpc("start_pdf_copy", { item });
  if (!error) return { id: data } as StartedCopy;
  if (notTheirs.has(error.code)) return { answer: "not theirs" };
  const problem = problems[error.code];
  if (!problem) throw error;
  return { answer: { problem } };
}

async function make(started: StartedCopy): Promise<Uint8Array | null> {
  try {
    const taken = await takeCopy(started);
    if (!taken) return null;
    const mark = {
      name: taken.investorName,
      date: formatFullDate(dayInKathmandu(taken.startedAt)),
      number: taken.number,
    };
    return await makeCopy(taken.original, mark, openPassword(taken.sealedPassword, taken.item));
  } catch (error) {
    console.error("A copy was not made:", safeReason(error));
    return null;
  }
}
