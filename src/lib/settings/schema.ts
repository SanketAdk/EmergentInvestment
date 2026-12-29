import { z } from "zod";
import { safeLink } from "@/lib/links";

const line = z.string().trim().max(300);
const socialLink = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]);

/** What each row of site_settings holds. Stage 7 adds the screen that edits them. */
export const settingSchemas = {
  menu: z.object({
    items: z.array(z.object({ label: line.min(1), href: safeLink })).max(12),
  }),
  footer: z.object({ note: line }),
  company: z.object({
    name: line.min(1),
    address: line.min(1),
    email: z.email(),
    phone: line.min(1),
  }),
  social: z.object({ facebook: socialLink, instagram: socialLink, linkedin: socialLink }),
  /** Null means the logo that is built in. */
  logo: z.object({ mediaId: z.uuid().nullable() }),
  portal: z.object({ welcome: z.string().trim().max(3000) }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type Setting<Key extends SettingKey> = z.infer<(typeof settingSchemas)[Key]>;
