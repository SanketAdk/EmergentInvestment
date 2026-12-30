import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** The old address of the activity record. "Not found" for everybody but managers. */
export default async function OldActivityPage() {
  await requireManager();
  redirect("/admin/dashboard/activity");
}
