import "server-only";
import { isStaffRole, type ReadyManager, type StaffRole } from "@/lib/auth/types";
import { userClient } from "@/lib/supabase/user-client";

export type StaffMember = {
  id: string;
  role: StaffRole;
  name: string;
  username: string | null;
  email: string | null;
  disabled: boolean;
  temporaryPassword: boolean;
};

export const mostEmployees = 3;
export const roleNames: Record<StaffRole, string> = {
  superadmin: "Superadmin",
  owner: "Owner",
  employee: "Employee",
};
const order: StaffRole[] = ["superadmin", "owner", "employee"];

/** Who this person may change. The database has the same rule, and decides. */
export const mayManage = (manager: ReadyManager, member: StaffMember) =>
  member.role === "employee" || (member.role === "owner" && manager.role === "superadmin");

/** Read as the signed-in person, so the database checks again. */
export async function listStaff(): Promise<StaffMember[]> {
  const { data, error } = await (await userClient())
    .from("profiles")
    .select("id, role, full_name, username, email, status, must_change_password")
    .neq("role", "investor")
    .order("full_name");
  if (error) throw error;
  return data
    .flatMap((row) =>
      isStaffRole(row.role)
        ? [
            {
              id: row.id,
              role: row.role,
              name: row.full_name,
              username: row.username,
              email: row.email,
              disabled: row.status !== "active",
              temporaryPassword: row.must_change_password,
            },
          ]
        : [],
    )
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
}

export const findStaff = async (id: string): Promise<StaffMember | null> =>
  (await listStaff()).find((member) => member.id === id) ?? null;
