import "server-only";
import { staffGate } from "@/lib/auth/session";
import { isManagerRole } from "@/lib/auth/types";
import { dateAndTime } from "@/lib/dates";
import { userClient } from "@/lib/supabase/user-client";

export type ItemPeople = { created: string; published: string };

const text = (name: string | null, at: string | null) =>
  name ? `${name}${at ? `, ${dateAndTime.format(new Date(at))}` : ""}` : "Not known";

/** Null for an employee. The database gives this to managers only. */
export async function findItemPeople(id: string, isPublished: boolean): Promise<ItemPeople | null> {
  const gate = await staffGate();
  if (gate.step !== "ready" || !isManagerRole(gate.caller.role)) return null;
  const { data, error } = await (await userClient())
    .from("item_people")
    .select("created_by, created_at, published_by, published_at")
    .eq("item_id", id)
    .maybeSingle();
  if (error) throw error;
  return {
    created: text(data?.created_by ?? null, data?.created_at ?? null),
    published:
      data?.published_by || isPublished
        ? text(data?.published_by ?? null, data?.published_at ?? null)
        : "Not published yet",
  };
}
