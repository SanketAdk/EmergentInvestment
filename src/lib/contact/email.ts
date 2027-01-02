import "server-only";
import { sendEmail } from "@/lib/email/send";
import { site } from "@/lib/site";
import type { Message } from "./message";

/**
 * Tells the owner about a message that is already saved. It goes to the owner
 * only, never to the visitor: otherwise a stranger could use the form to send
 * mail to others. Plain text, so nothing that was typed can become a link or an
 * image by itself. The log gets a status, never what was written.
 */
export async function emailOwner({ name, email, subject, message }: Message): Promise<"sent" | "off" | "failed"> {
  const to = process.env.CONTACT_EMAIL_TO?.trim();
  if (!to) return "off";
  return sendEmail({
    to,
    replyTo: email,
    subject: `Message from the website: ${subject}`,
    text: `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}\n\n--\nSent with the form on ${site.url}. It is also kept at ${site.url}/admin/messages. Your reply goes to the person above. Nobody has checked that the name and address are really theirs.`,
  });
}
