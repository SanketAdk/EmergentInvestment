import "server-only";

const setting = (name: string) => process.env[name]?.trim() ?? "";

/**
 * Where emails are handed over. A test may put a catcher in its place, but only
 * one on the same computer, so this can never send mail to another service.
 */
function service(): string {
  const catcher = setting("EMAIL_TEST_CATCHER");
  if (!catcher) return "https://api.resend.com/emails";
  const { protocol, hostname, href } = new URL(catcher);
  if (protocol !== "http:" || hostname !== "127.0.0.1") {
    throw new Error("EMAIL_TEST_CATCHER must be on 127.0.0.1");
  }
  return href;
}

export const canSendEmail = (): boolean =>
  Boolean(setting("RESEND_API_KEY") && setting("CONTACT_EMAIL_FROM"));

type Email = { to: string; subject: string; text: string; replyTo?: string };

/**
 * Sends one email, as plain text, so nothing in it can become a link or an image
 * by itself. The log gets a status, never the address or the words.
 */
export async function sendEmail({ to, subject, text, replyTo }: Email): Promise<"sent" | "off" | "failed"> {
  if (!canSendEmail()) return "off";
  try {
    const response = await fetch(service(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${setting("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: setting("CONTACT_EMAIL_FROM"),
        to,
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        text,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return "sent";
    console.error("An email was refused:", response.status);
  } catch (error) {
    console.error("An email failed:", error instanceof Error ? error.name : "unknown error");
  }
  return "failed";
}
