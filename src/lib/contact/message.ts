import { z } from "zod";

/*
 * The message form on the home page. The browser and the server check with the
 * same rules. Keep the lengths in step with the table "messages".
 */

/** Everything is plain text. Characters that cannot be seen are taken out. */
const clean = (keep: RegExp) => (text: string) => text.replace(/\r\n?/g, "\n").replace(keep, " ").trim();
const line = (label: string, most: number) =>
  z
    .string()
    .max(most * 4, `This is too long. Use at most ${most} characters.`)
    .transform(clean(/[\p{Cc}\u2028\u2029]+/gu))
    .pipe(
      z.string().min(1, label).max(most, `This is too long. Use at most ${most} characters.`),
    );

const messageShape = z.object({
  name: line("Enter your name.", 100),
  email: z
    .string()
    .trim()
    .max(200, "This is too long. Use at most 200 characters.")
    .pipe(z.email("Enter a full email address, such as name@example.com.")),
  subject: line("Enter a subject.", 150),
  message: z
    .string()
    .max(20_000, "This is too long. Use at most 5000 characters.")
    .transform(clean(/[^\P{Cc}\n\t]/gu))
    .pipe(
      z
        .string()
        .min(1, "Write your message.")
        .max(5000, "This is too long. Use at most 5000 characters."),
    ),
});
export type Message = z.output<typeof messageShape>;
type MessageField = keyof Message;
export type MessageProblems = Partial<Record<MessageField, string>>;

/** People never see this field, and a simple spam program fills in everything. */
export const trapField = "fax_number";

export type ContactReply =
  | { result: "sent" }
  | { result: "problems"; problems: MessageProblems }
  | { result: "too-many" }
  | { result: "failed" };

export const contactAddress = "/contact/request";

export function checkMessage(raw: unknown): { message: Message } | { problems: MessageProblems } {
  const read = messageShape.safeParse(raw);
  if (read.success) return { message: read.data };
  const problems: MessageProblems = {};
  for (const { path, message } of read.error.issues) {
    problems[path[0] as MessageField] ??= message;
  }
  return { problems };
}
