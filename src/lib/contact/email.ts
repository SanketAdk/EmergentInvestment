import "server-only";
import { site } from "@/lib/site";
import type { Message } from "./message";

const resend = "https://api.resend.com/emails";
const setting = (name: string) => process.env[name]?.trim() ?? "";

/**
 * Tells the owner about a message that is already saved. It goes to the owner
 * only, never to the visitor: otherwise a stranger could use the form to send
 * mail to others. Plain text, so nothing that was typed can become a link or an
 * image by itself. The log gets a status, never what was written.
 */
export async function emailOwner({ name, email, subject, message }: Message): Promise<"sent" | "off" | "failed"> {
  const [key, from, to] = ["RESEND_API_KEY", "CONTACT_EMAIL_FROM", "CONTACT_EMAIL_TO"].map(setting);
  if (!key || !from || !to) return "off";
  try {
    const response = await fetch(resend, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        reply_to: email,
        subject: `Message from the website: ${subject}`,
        text: `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}\n\n--\nSent with the form on ${site.url}. It is also kept at ${site.url}/admin/messages. Your reply goes to the person above. Nobody has checked that the name and address are really theirs.`,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return "sent";
    console.error("A message was saved, but its email was refused:", response.status);
  } catch (error) {
    console.error("A message was saved, but its email failed:", error instanceof Error ? error.name : "unknown error");
  }
  return "failed";
}
