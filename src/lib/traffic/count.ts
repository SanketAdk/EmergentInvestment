import "server-only";
import { createHmac } from "node:crypto";
import { setting } from "@/lib/supabase/settings";
import { safeReason } from "@/lib/supabase/safe-reason";
import { visitorClient } from "@/lib/supabase/visitor-client";

/*
 * Counts visits without storing anything about a visitor. The address and the
 * browser go into a keyed hash, and only a number from 0 to 16383 leaves it: a
 * point in the pattern of the day and in that of the month. Many visitors share
 * a point. The key changes each day and month, so two days cannot be compared.
 */

export type Visitor = { address: string | null; userAgent: string | null };

const points = 16384;
const hash = (text: string) =>
  createHmac("sha256", setting("LOGIN_THROTTLE_SECRET")).update(text).digest();
const point = (period: string, { address, userAgent }: Visitor) =>
  hash(`visitor:${period}:${address ?? "unknown"}:${userAgent ?? ""}`).readUInt32BE() % points;

/** The last hash is for the limit of an hour, like the one of the message form. */
export function visitKeys(visitor: Visitor, now = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" }).format(now);
  return {
    day_point: point(day, visitor),
    month_point: point(day.slice(0, 7), visitor),
    address_hash: hash(`visit:${visitor.address ?? "unknown"}`).toString("hex"),
  };
}

const robots =
  /bot\b|bot[/;_-]|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor|uptime|facebookexternalhit|whatsapp|telegram|curl|wget|python|java\/|go-http|node|axios|okhttp|libwww|scrapy|feed/i;

/** Programs that say what they are. Others are counted: nobody can tell. */
export const isRobot = (userAgent: string | null) => !userAgent || robots.test(userAgent);

/** Never throws: a visit that is not counted is no reason to fail. */
async function quietly(work: () => PromiseLike<{ error: { code?: string } | null }>): Promise<void> {
  try {
    const { error } = await work();
    if (error) throw error;
  } catch (error) {
    console.error("A visit was not counted:", safeReason(error));
  }
}

/** The database counts only the address of a page that everybody can open now. */
export const countVisit = (path: string, visitor: Visitor) =>
  quietly(() => visitorClient().rpc("record_visit", { visited: path, ...visitKeys(visitor) }));

export async function countDownload(item: string, visitor: Visitor): Promise<void> {
  if (isRobot(visitor.userAgent)) return;
  const { address_hash } = visitKeys(visitor);
  await quietly(() => visitorClient().rpc("record_download", { item, address_hash }));
}
