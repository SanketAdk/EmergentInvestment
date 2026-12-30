export type StaffStep = "login" | "code" | "password" | "setup" | "ready" | "unavailable";

type Facts = {
  passedCode: boolean;
  mustChangePassword: boolean;
  /** Confirmed ones only. Not needed once a code has been passed. */
  authenticators: number;
};

/** What a signed-in owner must do next. The code always comes first. */
export function staffStep({ passedCode, mustChangePassword, authenticators }: Facts): StaffStep {
  if (!passedCode && authenticators > 0) return "code";
  if (mustChangePassword) return "password";
  return passedCode ? "ready" : "setup";
}
