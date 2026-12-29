"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { logActivity, notLogged } from "@/lib/activity-log";
import { requireOwner } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/types";
import { removeUnusedCopies } from "@/lib/images/public-copies";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { isImageUsed } from "./list";

const failed = "The image was not deleted. Try again.";

/** Only an image that nothing uses, in no saved version either. */
export async function deleteImage(_state: FormState, form: FormData): Promise<FormState> {
  await requireOwner("/admin");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: failed };
  try {
    if (await isImageUsed(id.data)) {
      return { error: "This image is in use, or an older version still has it, so it stays." };
    }
    // A public copy goes first. Without its row nothing would find it again.
    if (!(await removeUnusedCopies())) return { error: failed };
    const client = await userClient();
    const { data: image, error } = await client
      .from("media")
      .select("path, alt")
      .eq("id", id.data)
      .maybeSingle();
    if (error) throw error;
    if (!image) return { done: "Deleted." };
    const file = await client.storage.from("private-files").remove([image.path]);
    if (file.error) throw file.error;
    const row = await client.from("media").delete().eq("id", id.data);
    if (row.error) throw row.error;
    const logged = await logActivity("image.deleted", { id: id.data, label: image.alt || "An image" });
    refresh();
    return { done: logged ? "Deleted." : `Deleted. ${notLogged}` };
  } catch (error) {
    console.error("An image was not deleted:", safeReason(error));
    return { error: failed };
  }
}
