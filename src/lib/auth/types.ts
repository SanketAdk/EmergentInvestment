/** Staff share /admin and /investors. Managers also look after the staff. */
export type StaffRole = "superadmin" | "owner" | "employee";
export type ManagerRole = Exclude<StaffRole, "employee">;
export type Role = StaffRole | "investor";

export const isStaffRole = (role: string): role is StaffRole =>
  role === "superadmin" || role === "owner" || role === "employee";
export const isManagerRole = (role: string): role is ManagerRole =>
  role === "superadmin" || role === "owner";

/** The two logins: /admin and /investors for staff, /login for investors. */
export type Entrance = "staff" | "investor";

/** Who is asking, from a session that the database confirms is still open. */
export type Caller = {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  phone: string | null;
  /** The address in Supabase Auth, from the session. Not always the person's email. */
  loginEmail: string | null;
  mustChangePassword: boolean;
  /** True once an authenticator code has been passed in this session. */
  passedCode: boolean;
};

export type StaffArea = "/admin" | "/investors";

declare const confirmed: unique symbol;
/** Only requireStaff() makes one. The secret key module asks for it, so a
 *  function there cannot be called before the caller has been confirmed. */
export type ReadyStaff = Caller & { role: StaffRole; readonly [confirmed]: true };
/** Only requireManager() makes one. */
export type ReadyManager = ReadyStaff & { role: ManagerRole };

/** What a form shows after a server action. */
export type FormState = {
  error?: string;
  done?: string;
  /** Messages by field name. */
  fields?: Record<string, string | undefined>;
  /** What was typed, to fill the form again. Never a password. */
  values?: Record<string, string>;
};
