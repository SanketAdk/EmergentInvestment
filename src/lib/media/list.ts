import "server-only";
import { userClient } from "@/lib/supabase/user-client";

export type ImageUsePlace = { place: "page" | "public" | "exclusive" | "settings"; id: string | null; title: string };
export type StoredImage = {
  id: string;
  alt: string;
  width: number;
  height: number;
  isPublic: boolean;
  uses: ImageUsePlace[];
};

async function readUses(): Promise<Map<string, ImageUsePlace[]>> {
  const { data, error } = await (await userClient()).rpc("image_uses");
  if (error) throw error;
  const uses = new Map<string, ImageUsePlace[]>();
  for (const { image, place, item, title } of data) {
    const list = uses.get(image) ?? [];
    list.push({ place: place as ImageUsePlace["place"], id: item, title });
    uses.set(image, list);
  }
  return uses;
}

/** Every image with the places that use it, as the signed-in owner. The newest first. */
export async function listImages(): Promise<StoredImage[]> {
  const [images, uses] = await Promise.all([
    (await userClient())
      .from("media")
      .select("id, alt, width, height, visibility")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(1000),
    readUses(),
  ]);
  if (images.error) throw images.error;
  return images.data.map(({ id, alt, width, height, visibility }) => ({
    id,
    alt,
    width,
    height,
    isPublic: visibility === "public",
    uses: uses.get(id) ?? [],
  }));
}

export const isImageUsed = async (id: string) => (await readUses()).has(id);

/** By every typed word, in the description and in the titles of where it is used. */
export function searchImages(images: readonly StoredImage[], typed: string): StoredImage[] {
  const words = typed.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return images.filter(({ alt, uses }) => {
    const text = [alt, ...uses.map(({ title }) => title)].join(" ").toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  });
}
