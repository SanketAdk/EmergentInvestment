import "server-only";
import type { ReadyStaff } from "@/lib/auth/types";
import { dateAndTime } from "@/lib/dates";
import { safeReason } from "@/lib/supabase/safe-reason";
import { lastSignIns } from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";

export type Investor = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  disabled: boolean;
  temporaryPassword: boolean;
};

const columns = "id, full_name, email, phone, status, must_change_password";

type Row = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: string;
  must_change_password: boolean;
};

const toInvestor = (row: Row): Investor => ({
  id: row.id,
  name: row.full_name,
  email: row.email,
  phone: row.phone,
  disabled: row.status !== "active",
  temporaryPassword: row.must_change_password,
});

/** Read as the signed-in person, so the database checks again. */
export async function listInvestors(): Promise<Investor[]> {
  const { data, error } = await (await userClient())
    .from("profiles")
    .select(columns)
    .eq("role", "investor")
    .order("full_name");
  if (error) throw error;
  return data.map(toInvestor);
}

export async function findInvestor(id: string): Promise<Investor | null> {
  const { data, error } = await (await userClient())
    .from("profiles")
    .select(columns)
    .eq("role", "investor")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data && toInvestor(data);
}

/** Ready to show, by account id. A failure must not hide the list itself. */
export async function lastSignInTexts(
  staff: ReadyStaff,
  investors: readonly Investor[],
): Promise<(id: string) => string> {
  try {
    const times = await lastSignIns(staff, new Set(investors.map(({ id }) => id)));
    return (id) => {
      const time = times.get(id);
      return time ? dateAndTime.format(new Date(time)) : "Never";
    };
  } catch (error) {
    console.error("Last sign-ins could not be read:", safeReason(error));
    return () => "Not available right now";
  }
}
