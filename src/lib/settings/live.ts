import "server-only";
import { cache } from "react";
import { publicImagesAddress } from "@/lib/security-headers";
import { site } from "@/lib/site";
import { setting } from "@/lib/supabase/settings";
import { unavailable, visitorClient } from "@/lib/supabase/visitor-client";
import { legalPages, type SiteDetails } from "./details";
import { type Setting, type SettingKey, settingSchemas } from "./schema";

const keys = ["company", "social", "footer", "logo"] as const;

/** Without the database: what is written in src/lib/site.ts, and no links. */
export const builtInDetails: SiteDetails = {
  company: {
    name: site.name,
    address: site.address,
    email: site.email,
    phone: site.phone,
    mapLink: "",
    mapPlace: "",
  },
  social: { facebook: "", linkedin: "", instagram: "" },
  footer: { note: "" },
  logo: null,
  legal: [],
};

/** Read as a visitor. It throws when the database cannot be read. */
export const readDetails = cache(async (): Promise<SiteDetails> => {
  const client = visitorClient();
  const [settings, legal] = await Promise.all([
    client.from("site_settings").select("key, value").in("key", keys),
    client.from("pages").select("slug, title").in("slug", legalPages).order("slug"),
  ]);
  if (settings.error) unavailable(settings.error);
  if (legal.error) unavailable(legal.error);

  const values = new Map((settings.data ?? []).map(({ key, value }) => [key, value]));
  function read<Key extends SettingKey>(key: Key, fallback: Setting<Key>): Setting<Key> {
    const checked = settingSchemas[key].safeParse(values.get(key));
    // By its name only, never what is in it.
    if (!checked.success) console.error(`The setting "${key}" is damaged and was not used.`);
    return checked.success ? (checked.data as Setting<Key>) : fallback;
  }

  const { mediaId } = read("logo", { mediaId: null });
  return {
    company: read("company", builtInDetails.company),
    social: read("social", builtInDetails.social),
    footer: read("footer", builtInDetails.footer),
    logo: mediaId ? await readLogo(mediaId) : null,
    legal: (legal.data ?? []).map(({ slug, title }) => ({ label: title, href: `/${slug}` })),
  };
});

async function readLogo(id: string): Promise<SiteDetails["logo"]> {
  const { data, error } = await visitorClient()
    .from("media")
    .select("path, width, height, visibility")
    .eq("id", id)
    .maybeSingle();
  if (error) unavailable(error);
  if (data?.visibility !== "public") return null;
  const address = publicImagesAddress(setting("SUPABASE_URL"));
  return { src: `${address}${data.path}`, width: data.width, height: data.height };
}

/** For a page that must open even when the settings cannot be read. */
export const readDetailsOrBuiltIn = () =>
  readDetails().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "The settings could not be read.");
    return builtInDetails;
  });
