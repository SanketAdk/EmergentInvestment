import "server-only";
import { isAuthApiError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { recordOwnChange, recordUnfinishedChange } from "@/lib/activity/own";
import { safeReason } from "@/lib/supabase/safe-reason";
import {
  beginAttempt,
  clearAttempts,
  clearMustChangePassword,
} from "@/lib/supabase/secret";
import { userClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { checkPassword } from "./check-password";
import { messages } from "./messages";
import { fieldErrors, newPasswordForm } from "./new-password";
import { attemptKeys } from "./throttle";
import { type Caller, type FormState, isStaffRole } from "./types";

const halfway =
  "Your password was changed, but the last step failed. Enter the new password as your current one and choose another.";

/**
 * Changes the caller's own password. The caller comes from the session, never
 * from input, and staff with an authenticator has already passed its code.
 *
 * All OTHER sessions end and this one stays, with its authenticator step:
 * Supabase Auth deletes every session but the one making the change, and
 * signOut({ scope: "others" }) then does the same on purpose, so that we do not
 * depend on a side effect. end_sessions() is not used here: it spares nobody.
 */
export async function changeOwnPassword(caller: Caller, input: unknown): Promise<FormState> {
  const parsed = newPasswordForm.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { current, next } = parsed.data;

  try {
    const { loginEmail } = caller;
    if (!loginEmail) return { error: messages.failed };

    const address = visitorAddress(await headers());
    const keys = attemptKeys("current-password", caller.id, address);
    if (!(await beginAttempt(keys))) return { error: messages.wait };

    const checked = await checkPassword(loginEmail, current, address);
    if (checked.result === "incorrect") {
      return { fields: { current: messages.wrongCurrentPassword } };
    }
    if (checked.result !== "correct") {
      return { error: checked.result === "wait" ? messages.wait : messages.failed };
    }
    await checked.discard();
    await clearAttempts(keys);

    const client = await userClient();
    const isStaff = isStaffRole(caller.role);
    if (isStaff) await recordOwnChange("password-changed");
    const changed = await client.auth.updateUser({ password: next, current_password: current });
    if (changed.error) {
      if (isStaff) await recordUnfinishedChange();
      if (isAuthApiError(changed.error)) {
        if (changed.error.code === "same_password") {
          return { fields: { next: "Choose a password you are not using now." } };
        }
        if (changed.error.code === "weak_password") {
          return { fields: { next: "This password is too weak. Choose another." } };
        }
        if (changed.error.status === 429) return { error: messages.wait };
      }
      console.error("A password was not changed:", safeReason(changed.error));
      return { error: messages.failed };
    }

    const others = await client.auth.signOut({ scope: "others" });
    if (others.error) {
      console.error("Other sessions were not ended:", safeReason(others.error));
      return { error: halfway };
    }

    // If somebody issued a new password at this very moment, this session has
    // just been ended, and the flag they set must stay.
    if ((await client.auth.getUser()).error) return { error: halfway };
    await clearMustChangePassword(caller.id);
    return { done: "Your password is changed. Every other device has been logged out." };
  } catch (error) {
    console.error("A password change failed:", safeReason(error));
    return { error: halfwayOrNothing };
  }
}

const halfwayOrNothing =
  "Something went wrong. If your old password no longer works, enter the new one as your current password and choose another.";
