import "server-only";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { newPdfPassword, openPassword, sealPassword } from "./password";
import { refusalTexts } from "./problems";
import { tryStoredPdf } from "./trial";

/*
 * What staff do with the password of an exclusive PDF, as the signed-in person.
 * The database checks the role, asks for an authenticator code of the last ten
 * minutes, and writes the entry in the activity record. Confirm the caller first.
 */

type Failure = "needs-code" | "no-password" | "gone" | "failed";
const failures: Record<string, Failure | undefined> = {
  EI401: "needs-code",
  EI428: "no-password",
  EI404: "gone",
};

function failure(what: string, error: unknown): Failure {
  const known = failures[(error as { code?: string }).code ?? ""];
  if (!known) console.error(`${what}:`, safeReason(error));
  return known ?? "failed";
}

/** True when the item has a password afterwards, also when it had one before. */
export async function createPdfPassword(item: string): Promise<boolean> {
  try {
    const { error } = await (await userClient()).rpc("create_pdf_password", {
      item,
      new_sealed: sealPassword(newPdfPassword(), item),
    });
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("A PDF password was not made:", safeReason(error));
    return false;
  }
}

export async function hasPdfPassword(item: string): Promise<boolean> {
  const { data, error } = await (await userClient()).rpc("has_pdf_password", { item });
  if (error) throw error;
  return data;
}

export async function readPdfPassword(
  item: string,
  purpose: "shown" | "copied",
): Promise<{ password: string } | { failure: Failure }> {
  try {
    const { data, error } = await (await userClient()).rpc("read_pdf_password", { item, purpose });
    if (error) throw error;
    return { password: openPassword(data, item) };
  } catch (error) {
    return { failure: failure("A PDF password was not read", error) };
  }
}

/** Does not answer the new password: showing it is a step of its own, with its own entry. */
export async function changePdfPassword(item: string): Promise<"changed" | Failure> {
  try {
    const { error } = await (await userClient()).rpc("change_pdf_password", {
      item,
      new_sealed: sealPassword(newPdfPassword(), item),
    });
    if (error) throw error;
    return "changed";
  } catch (error) {
    return failure("A PDF password was not changed", error);
  }
}

/** Why this upload cannot be published for investors, or null. Each file is tried once. */
export async function copyProblem(fileId: string): Promise<string | null> {
  const client = await userClient();
  const { data, error } = await client
    .from("pdf_files")
    .select("path, size_bytes, copy_tried_at")
    .eq("id", fileId)
    .single();
  if (error) throw error;
  if (data.copy_tried_at) return null;
  const tried = await tryStoredPdf(data.path, data.size_bytes);
  if ("refused" in tried) return refusalTexts[tried.refused];
  const noted = await client
    .from("pdf_files")
    .update({ copy_tried_at: new Date().toISOString() })
    .eq("id", fileId);
  // Then it is only tried again the next time.
  if (noted.error) console.error("A trial copy was not noted:", safeReason(noted.error));
  return null;
}
