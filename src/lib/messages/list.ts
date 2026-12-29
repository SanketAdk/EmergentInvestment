import "server-only";
import { dateAndTime } from "@/lib/dates";
import { userClient } from "@/lib/supabase/user-client";

export const messagesPerPage = 50;

type StoredMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  body: string;
  sentAt: string;
};

/** As the signed-in owner, so the database checks again. The newest first. */
export async function listMessages(page: number): Promise<{ messages: StoredMessage[]; total: number }> {
  const from = (page - 1) * messagesPerPage;
  const { data, count, error } = await (await userClient())
    .from("messages")
    .select("id, name, email, subject, body, sent_at", { count: "exact" })
    .order("sent_at", { ascending: false })
    .order("id")
    .range(from, from + messagesPerPage - 1);
  // A page after the last one. That is an empty list, and no failure.
  if (error?.code === "PGRST103") return { messages: [], total: from };
  if (error) throw error;
  return {
    total: count ?? data.length,
    messages: data.map(({ sent_at, ...message }) => ({
      ...message,
      sentAt: dateAndTime.format(new Date(sent_at)),
    })),
  };
}
