import "server-only";
import { z } from "zod";
import { dateAndTime } from "@/lib/dates";
import { isStaffRole } from "@/lib/auth/types";
import { roleNames } from "@/lib/staff/role-names";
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

type Entry = {
  id: number;
  /** The last time too, when several saves are one entry. */
  when: string;
  what: string;
  about: string;
  who: string;
  role: string;
  device: string;
};

const timeOnly = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Kathmandu" });

/** "29 December 2026 at 14:02", or "29 December 2026 at 14:02 to 14:48, 12 times". */
export function whenText(first: string, last: string, times: number): string {
  const start = dateAndTime.format(new Date(first));
  return times > 1 ? `${start} to ${timeOnly.format(new Date(last))}, ${times} times` : start;
}

/** As the signed-in manager, so the database checks again. The newest first. */
export async function listActivity({ about, from, to, page }: ActivityFilter): Promise<{
  entries: Entry[];
  total: number;
}> {
  const client = await userClient();
  let query = client
    .from("activity_log")
    .select("id, actor, actor_name, actor_role, device, action, target_label, created_at, last_at, times", {
      count: "exact",
    });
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

  return {
    total: count ?? data.length,
    entries: data.map((row) => ({
      id: row.id,
      when: whenText(row.created_at, row.last_at, row.times),
      what: actionText(row.action),
      about: row.target_label ?? "",
      who: row.actor ? (row.actor_name ?? "An account that was deleted") : "The terminal",
      role: row.actor_role && isStaffRole(row.actor_role) ? roleNames[row.actor_role] : "",
      device: row.device ?? "",
    })),
  };
}
