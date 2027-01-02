import { z } from "zod";
import type { StaffDetails } from "@/lib/accounts/change";
import { normalizeEmail, normalizeUsername } from "@/lib/auth/identifier";

const usernameField = z.string().transform((text, context) => {
  const username = normalizeUsername(text);
  if (username === null) {
    context.addIssue({
      code: "custom",
      message: "Use 3 to 30 letters, digits, dots, hyphens or underscores. Start with a letter.",
    });
    return z.NEVER;
  }
  return username;
});

const nameField = z
  .string()
  .transform((text) => text.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Enter a name.").max(200, "This name is too long."));

export const staffForm = z
  .object({
    name: nameField,
    username: usernameField,
    email: z.string().transform((text, context) => {
      if (text.trim() === "") return null;
      const email = normalizeEmail(text);
      if (email === null) context.addIssue({ code: "custom", message: "This is not an email address." });
      return email;
    }),
  })
  .transform(({ name, username, email }): StaffDetails => ({ full_name: name, username, email }));

/** Without the email, which has a form of its own. */
export const staffEditForm = z
  .object({ name: nameField, username: usernameField })
  .transform(({ name, username }) => ({ full_name: name, username }));

/** The people on both sides, and a username for an owner who has none yet. */
export const handoverForm = z.object({
  oldOwner: z.uuid(),
  newOwner: z.uuid("Choose an employee."),
  // Empty when the owner has one already, and then the field is not there.
  username: z.literal("").transform(() => null).or(usernameField).optional().default(null),
});
