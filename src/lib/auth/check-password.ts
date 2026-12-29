import "server-only";
import { isAuthApiError } from "@supabase/supabase-js";
import { safeReason } from "@/lib/supabase/safe-reason";
import { passwordClient } from "@/lib/supabase/user-client";

type Checked =
  | {
      result: "correct";
      tokens: { access_token: string; refresh_token: string };
      /** Deletes the session this check opened. */
      discard: () => Promise<void>;
    }
  | { result: "incorrect" | "wait" | "unavailable" };

/** Signs in without setting a cookie. The caller uses the session or discards it. */
export async function checkPassword(
  loginEmail: string,
  password: string,
  address: string | null,
): Promise<Checked> {
  const client = passwordClient(address);
  const { data, error } = await client.auth.signInWithPassword({ email: loginEmail, password });
  if (error) {
    if (isAuthApiError(error)) {
      if (error.code === "invalid_credentials") return { result: "incorrect" };
      if (error.status === 429) return { result: "wait" };
    }
    console.error("A password could not be checked:", safeReason(error));
    return { result: "unavailable" };
  }
  const { access_token, refresh_token } = data.session;
  return {
    result: "correct",
    tokens: { access_token, refresh_token },
    async discard() {
      const { error: discardError } = await client.auth.signOut({ scope: "local" });
      if (discardError) console.error("A session was not discarded:", safeReason(discardError));
    },
  };
}
