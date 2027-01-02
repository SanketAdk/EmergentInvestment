import { z } from "zod";

// The same rules as Supabase: see docs/SUPABASE-SETTINGS.md. 72 is its longest.
export const passwordHint = "At least 12 characters, with letters and digits.";

const bytes = (text: string) => new TextEncoder().encode(text).length;

const next = z
  .string()
  .min(12, "Use at least 12 characters.")
  .refine((text) => /[a-z]/i.test(text) && /[0-9]/.test(text), "Use both letters and digits.")
  .refine((text) => bytes(text) <= 72, "This is too long. Use at most 72 characters.");
const twice = {
  check: (form: { next: string; repeat: string }) => form.next === form.repeat,
  says: { path: ["repeat"], message: "The two new passwords are not the same." },
};

/** Without the current password, for somebody who has forgotten it. */
export const chosenPassword = z.object({ next, repeat: z.string() }).refine(twice.check, twice.says);

export const newPasswordForm = z
  .object({
    current: z.string().min(1, "Enter your current password.").max(200, "This is too long."),
    next,
    repeat: z.string(),
  })
  .refine(twice.check, twice.says)
  .refine((form) => form.next !== form.current, {
    path: ["next"],
    message: "Choose a password you are not using now.",
  });

/** The first message for each field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0])] ??= issue.message;
  return fields;
}
