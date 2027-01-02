import { z } from "zod";
import { storedMenu } from "@/lib/menu/schema";
import { isMapLink } from "./map-link";

const line = z.string().trim().max(300);
const httpsLink = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]);

/** What each row of site_settings holds. The menu has a screen of its own. */
export const settingSchemas = {
  menu: storedMenu,
  footer: z.object({ note: line }),
  company: z.object({
    name: line.min(1),
    address: line.min(1),
    email: z.email(),
    phone: line.min(1).regex(/^\+?[\d\s()-]{5,30}$/),
    /** Empty means a search for the address. */
    mapLink: z.string().trim().max(2000).refine((link) => link === "" || isMapLink(link)),
    /** What the map link leads to. The server finds it when saving, and never takes it from a form. */
    mapPlace: z.string().max(300).default(""),
  }),
  social: z.object({ facebook: httpsLink, instagram: httpsLink, linkedin: httpsLink }),
  /** Null means the logo that is built in. */
  logo: z.object({ mediaId: z.uuid().nullable() }),
  portal: z.object({ welcome: z.string().trim().max(3000) }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type Setting<Key extends SettingKey> = z.infer<(typeof settingSchemas)[Key]>;
