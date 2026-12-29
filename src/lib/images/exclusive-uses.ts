import "server-only";
import { userClient } from "@/lib/supabase/user-client";

/** From the database, which refuses this in every other way too. */
export const sharedImageCode = "EI420";

/**
 * Why these images may not be shown to the public, or null. An image of
 * exclusive research never becomes public, also when it is only in an old
 * version. Only the owner reads this, so it may name the item.
 */
export async function exclusiveImageProblem(ids: readonly string[]): Promise<string | null> {
  const images = [...new Set(ids)];
  if (images.length === 0) return null;
  const { data, error } = await (await userClient()).rpc("exclusive_image_uses", { images });
  if (error) throw error;
  return data.length > 0 ? exclusiveImageMessage(data.map(({ title }) => title)) : null;
}

export const exclusiveImageMessage = (titles: readonly string[]): string =>
  `An image here is also used in exclusive research${
    titles.length > 0 ? `: ${titles.map((title) => `“${title}”`).join(", ")}` : ""
  }. Such an image can never be public. Choose another one, or add it again as a new file if everyone may see it.`;
