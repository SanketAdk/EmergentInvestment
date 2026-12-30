import "server-only";
import { z } from "zod";
import { userClient } from "@/lib/supabase/user-client";

const count = z.coerce.number();
const totals = z.object({ views: count, visitors: count, downloads: count });
const report = z.object({
  since: z.string().nullable(),
  today: totals,
  thisMonth: totals,
  lastMonth: totals,
  months: z.array(z.object({ month: z.string(), views: count, visitors: count })),
  pages: z.array(z.object({ path: z.string(), times: count })),
  files: z.array(z.object({ title: z.string(), isPublic: z.boolean(), times: count })),
});
export type TrafficReport = z.infer<typeof report>;

/** As the signed-in manager, so the database checks again. */
export async function readTraffic(): Promise<TrafficReport> {
  const { data, error } = await (await userClient()).rpc("traffic_report");
  if (error) throw error;
  return report.parse(data);
}
