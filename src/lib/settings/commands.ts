import { z } from "zod";
import type { Expected } from "@/lib/pages/commands";
import type { Setting } from "./schema";

/* What the owner's settings screen asks the server, and what it answers. */

export const settingsAddress = "/admin/settings/request";

export const groups = ["company", "social", "footer", "portal", "logo"] as const;
export type Group = (typeof groups)[number];

export const settingsCommand = z.object({
  group: z.enum(groups),
  /** The time of the settings that this screen started from. */
  opened: z.iso.datetime({ offset: true }),
  value: z.unknown(),
});
export type SettingsInput = z.input<typeof settingsCommand>;

export type SettingsReply =
  | { result: "done"; message: string; opened: string; expected: Expected[]; imagesLeft: boolean }
  | { result: "problems"; problems: Record<string, string> }
  | { result: "signed-out" }
  | { result: "failed"; message: string };

export type StoredSettings = { [Name in Group]: { value: Setting<Name>; opened: string } };
