import "server-only";
import { z } from "zod";
import { startOfDay } from "@/lib/activity/list";
import { isStaffRole } from "@/lib/auth/types";
import { dateAndTime } from "@/lib/dates";
import { roleNames } from "@/lib/staff/role-names";
import { userClient } from "@/lib/supabase/user-client";

export const loginsPerPage = 100;

const day = z.iso.date().catch("");
/** The filter as it stands in the address of the page. Nonsense counts as no filter. */
export const loginFilter = z.object({
  show: z.enum(["", "ok", "failed"]).catch(""),
  who: z.enum(["", "staff", "investor", "unknown"]).catch(""),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
type LoginFilter = z.infer<typeof loginFilter>;

const outcomes: Record<string, string> = {
  ok: "Logged in",
  password: "Failed: name or password",
  code: "Failed: authenticator code",
  limit: "Refused: too many attempts",
};

export type LoginEntry = {
  id: number;
  when: string;
  who: string;
  role: string;
  outcome: string;
  where: string;
  device: string;
};

/** As the signed-in manager, so the database checks again. The newest first. */
export async function listLogins({ show, who, from, to, page }: LoginFilter): Promise<{
  entries: LoginEntry[];
  total: number;
  /** Failed ones above the daily limit, in the same days. */
  more: number;
}> {
  const client = await userClient();
  let query = client
    .from("login_records")
    .select("id, at, entrance, outcome, account, name, role, device", { count: "exact" });
  let overflow = client.from("login_overflow").select("times");
  if (show === "ok") query = query.eq("outcome", "ok");
  if (show === "failed") query = query.neq("outcome", "ok");
  if (who === "unknown") query = query.is("account", null);
  if (who === "investor") query = query.eq("role", "investor");
  if (who === "staff") query = query.in("role", ["superadmin", "owner", "employee"]);
  if (from) {
    query = query.gte("at", startOfDay(from));
    overflow = overflow.gte("day", from);
  }
  if (to) {
    query = query.lt("at", startOfDay(to, 1));
    overflow = overflow.lte("day", to);
  }
  const first = (page - 1) * loginsPerPage;
  const [found, extra] = await Promise.all([
    query.order("at", { ascending: false }).order("id", { ascending: false }).range(first, first + loginsPerPage - 1),
    overflow,
  ]);
  if (extra.error) throw extra.error;
  const more = extra.data.reduce((sum, { times }) => sum + times, 0);
  // A page after the last one. That is an empty list, and no failure.
  if (found.error?.code === "PGRST103") return { entries: [], total: first, more };
  if (found.error) throw found.error;
  return {
    total: found.count ?? found.data.length,
    more,
    entries: found.data.map((row) => ({
      id: row.id,
      when: dateAndTime.format(new Date(row.at)),
      who: row.account ? (row.name ?? "") : "Unknown account",
      role: row.role ? (isStaffRole(row.role) ? roleNames[row.role] : "Investor") : "",
      outcome: outcomes[row.outcome] ?? row.outcome,
      where: row.entrance === "staff" ? "Staff login" : "Investor login",
      device: row.device ?? "",
    })),
  };
}
