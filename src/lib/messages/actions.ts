"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { logActivity, notLogged } from "@/lib/activity-log";
import { requireOwner } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/types";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

export async function deleteMessage(_state: FormState, form: FormData): Promise<FormState> {
  await requireOwner("/admin");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "It did not finish. Load the page again." };
  try {
    const { data, error } = await (await userClient())
      .from("messages")
      .delete()
      .eq("id", id.data)
      .select("id");
    if (error) throw error;
    // Without the name: the log stays when the message is gone.
    const logged =
      data.length === 0 || (await logActivity("message.deleted", { id: id.data, label: "A message" }));
    refresh();
    return { done: logged ? "Deleted." : `Deleted. ${notLogged}` };
  } catch (error) {
    console.error("A message was not deleted:", safeReason(error));
    return { error: "It was not deleted. Try again." };
  }
}
