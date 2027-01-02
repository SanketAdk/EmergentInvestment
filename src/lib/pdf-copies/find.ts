import "server-only";
import { dateAndTime } from "@/lib/dates";
import { userClient } from "@/lib/supabase/user-client";
import { tidyCopyNumber } from "./copy-number";

export type FoundCopy = {
  number: string;
  item: { id: string; title: string };
  investor: { id: string; name: string; hasAccount: boolean };
  state: string;
  at: string;
};

const states: Record<string, string> = {
  ready: "Made and sent",
  failed: "Could not be made. No file was sent.",
  started: "Did not finish. No file was sent.",
};

/** As the signed-in staff. Null when there is no such copy. */
export async function findCopy(typed: string): Promise<FoundCopy | null> {
  const copy_number = tidyCopyNumber(typed);
  if (!copy_number) return null;
  const { data, error } = await (await userClient()).rpc("find_pdf_copy", { copy_number }).maybeSingle();
  if (error) throw error;
  return (
    data && {
      number: data.number,
      item: { id: data.publication_id, title: data.title },
      investor: { id: data.investor_id, name: data.investor_name, hasAccount: data.account_exists },
      state: states[data.status] ?? data.status,
      at: dateAndTime.format(new Date(data.started_at)),
    }
  );
}
