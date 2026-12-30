import type { StaffRole } from "@/lib/auth/types";

export const roleNames: Record<StaffRole, string> = {
  superadmin: "Superadmin",
  owner: "Owner",
  employee: "Employee",
};
