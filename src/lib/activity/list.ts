import "server-only";
import { z } from "zod";
import { dateAndTime } from "@/lib/dates";
import { userClient } from "@/lib/supabase/user-client";
import { type ActionGroup, actionGroups, actionsIn, actionText } from "./labels";

export const entriesPerPage = 100;

const day = z.iso.date().catch("");
/** The filter as it stands in the address of the page. Nonsense counts as no filter. */
export const activityFilter = z.object({
  about: z
    .string()
    .refine((value): value is ActionGroup => Object.hasOwn(actionGroups, value))
    .or(z.literal(""))
    .catch(""),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
type ActivityFilter = z.infer<typeof activityFilter>;

/** The start of a calendar day in Kathmandu, some days later if asked. */
export function startOfDay(date: string, daysLater = 0): string {
  const start = new Date(`${date}T00:00:00+05:45`);
  start.setUTCDate(start.getUTCDate() + daysLater);
  return start.toISOString();
}

type Entry = { id: number; when: string; what: string; about: string; who: string };

/** As the signed-in owner, so the database checks again. The newest first. */
export async function listActivity({ about, from, to, page }: ActivityFilter): Promise<{
  entries: Entry[];
  total: number;
}> {
  const client = await userClient();
  let query = client
    .from("activity_log")
    .select("id, actor, action, target_label, created_at", { count: "exact" });
  if (about) query = query.in("action", actionsIn(about));
  if (from) query = query.gte("created_at", startOfDay(from));
  if (to) query = query.lt("created_at", startOfDay(to, 1));
  const first = (page - 1) * entriesPerPage;
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(first, first + entriesPerPage - 1);
  // A page after the last one. That is an empty list, and no failure.
  if (error?.code === "PGRST103") return { entries: [], total: first };
  if (error) throw error;

  const actors = [...new Set(data.flatMap(({ actor }) => (actor ? [actor] : [])))];
  const people = actors.length
    ? await client.from("profiles").select("id, full_name").in("id", actors)
    : { data: [], error: null };
  if (people.error) throw people.error;
  const names = new Map(people.data.map(({ id, full_name }) => [id, full_name]));
  return {
    total: count ?? data.length,
    entries: data.map(({ id, actor, action, target_label, created_at }) => ({
      id,
      when: dateAndTime.format(new Date(created_at)),
      what: actionText(action),
      about: target_label ?? "",
      who: actor ? (names.get(actor) ?? "An account that was deleted") : "A script",
    })),
  };
}
