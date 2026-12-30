"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/types";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";

export async function deleteMessage(_state: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/admin");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "It did not finish. Load the page again." };
  try {
    const { error } = await (await userClient())
      .from("messages")
      .delete()
      .eq("id", id.data);
    if (error) throw error;
    refresh();
    return { done: "Deleted." };
  } catch (error) {
    console.error("A message was not deleted:", safeReason(error));
    return { error: "It was not deleted. Try again." };
  }
}
