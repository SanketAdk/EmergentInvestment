import { z } from "zod";
import { normalizeEmail, normalizePhone } from "@/lib/auth/identifier";

export type InvestorDetails = { full_name: string; email: string | null; phone: string | null };

/** An empty field becomes null. Anything else must be readable. */
const contact = (normalize: (text: string) => string | null, message: string) =>
  z.string().max(254, "This is too long.").transform((text, context) => {
    if (text.trim() === "") return null;
    const value = normalize(text);
    if (value === null) context.addIssue({ code: "custom", message });
    return value;
  });

export const investorForm = z
  .object({
    name: z
      .string()
      .transform((text) => text.trim().replace(/\s+/g, " "))
      .pipe(z.string().min(1, "Enter a name.").max(200, "This name is too long.")),
    email: contact(normalizeEmail, "This is not an email address."),
    phone: contact(normalizePhone, "This is not a phone number."),
  })
  .refine((form) => form.email !== null || form.phone !== null, {
    path: ["email"],
    message: "Enter an email, a mobile number, or both.",
  })
  .transform(({ name, email, phone }): InvestorDetails => ({ full_name: name, email, phone }));
