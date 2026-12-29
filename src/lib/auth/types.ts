export type Role = "owner" | "investor";

/** Who is asking, from a session that the database confirms is still open. */
export type Caller = {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  phone: string | null;
  mustChangePassword: boolean;
  /** True once an authenticator code has been passed in this session. */
  passedCode: boolean;
};

export type OwnerArea = "/admin" | "/investors";

declare const confirmed: unique symbol;
/** Only requireOwner() makes one. The secret key module asks for it, so a
 *  function there cannot be called before the owner has been confirmed. */
export type ReadyOwner = Caller & { readonly [confirmed]: true };

/** What a form shows after a server action. */
export type FormState = {
  error?: string;
  done?: string;
  /** Messages by field name. */
  fields?: Record<string, string | undefined>;
  /** What was typed, to fill the form again. Never a password. */
  values?: Record<string, string>;
};
