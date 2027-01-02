import "server-only";
import { exclusiveImageProblem } from "@/lib/images/exclusive-uses";
import { makeImagesPublic, removeUnusedCopies } from "@/lib/images/public-copies";
import { expectedMenu, refreshAll } from "@/lib/pages/refresh";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import type { Group, SettingsReply, StoredSettings } from "./commands";
import { builtInDetails } from "./live";
import { findPlace } from "./map-link";
import { type Setting, settingSchemas } from "./schema";

const help: Record<string, string> = {
  address: "Enter an address of at most 300 characters.",
  email: "Enter a full email address, such as name@example.com.",
  phone: "Enter a phone number with digits, spaces and a + only.",
  mapLink: "Use a link from Google Maps that starts with https://, or leave it empty. Do not paste HTML.",
  facebook: "Use a full address that starts with https://, or leave it empty.",
  linkedin: "Use a full address that starts with https://, or leave it empty.",
  instagram: "Use a full address that starts with https://, or leave it empty.",
  note: "Use at most 300 characters.",
  welcome: "Use at most 3000 characters.",
};

const failed = (message: string): SettingsReply => ({ result: "failed", message });
const again = "It did not finish. Check your connection and try again.";

/** For the owner's screen. A damaged group starts empty, so that it can be written again. */
export async function readSettings(): Promise<StoredSettings> {
  const { data, error } = await (await userClient())
    .from("site_settings")
    .select("key, value, updated_at");
  if (error) throw error;
  const group = <Name extends Group>(name: Name, empty: Setting<Name>) => {
    const row = data.find(({ key }) => key === name);
    if (!row) throw new Error("A group of settings is missing.");
    const read = settingSchemas[name].safeParse(row.value);
    return { value: read.success ? (read.data as Setting<Name>) : empty, opened: row.updated_at };
  };
  return {
    company: group("company", builtInDetails.company),
    social: group("social", builtInDetails.social),
    footer: group("footer", builtInDetails.footer),
    portal: group("portal", { welcome: "" }),
    logo: group("logo", { mediaId: null }),
  };
}

/** Google is asked only when the link is a new one, so that the rest can always be saved. */
async function placeOf(mapLink: string): Promise<string | null> {
  if (mapLink === "") return "";
  const { company } = await readSettings();
  const isSame = company.value.mapLink === mapLink && company.value.mapPlace !== "";
  return isSame ? company.value.mapPlace : findPlace(mapLink);
}

/** Saves one group as the signed-in owner. The caller has already been confirmed. */
export async function saveSettings(group: Group, opened: string, raw: unknown): Promise<SettingsReply> {
  try {
    const checked = settingSchemas[group].safeParse(raw);
    if (!checked.success) {
      const problems: Record<string, string> = {};
      for (const { path } of checked.error.issues) {
        const field = String(path[0]);
        problems[field] ??= help[field] ?? "This cannot be saved.";
      }
      return { result: "problems", problems };
    }
    const value = checked.data;
    if ("mapLink" in value) {
      const place = await placeOf(value.mapLink);
      if (place === null) {
        return {
          result: "problems",
          problems: { mapLink: "No place was found behind this link. Copy it again from Google Maps, or try again later." },
        };
      }
      value.mapPlace = place;
    }
    if ("mediaId" in value && value.mediaId) {
      const problem = await exclusiveImageProblem([value.mediaId]);
      if (problem) return failed(problem);
      // Before the setting changes, so that the site never shows a logo that is not there.
      const made = await makeImagesPublic([value.mediaId]);
      if (made !== "done") {
        await removeUnusedCopies();
        return failed(made === "missing" ? "This image no longer exists. Add it again." : again);
      }
    }
    const { data, error } = await (await userClient())
      .from("site_settings")
      .update({ value })
      .eq("key", group)
      .eq("updated_at", opened)
      .select("updated_at");
    if (error) throw error;
    const [row] = data;
    // An old screen must not undo a newer change.
    if (!row) {
      if (group === "logo") await removeUnusedCopies();
      return failed("Nothing was saved: this was changed somewhere else after you opened this screen. Load the page again.");
    }

    // Again: somebody else's clean-up may have removed the copy just before the change.
    if ("mediaId" in value && value.mediaId) await makeImagesPublic([value.mediaId]);

    const isPublic = group !== "portal";
    if (isPublic) refreshAll();
    const imagesLeft = group === "logo" && !(await removeUnusedCopies());
    return {
      result: "done",
      message: "Saved.",
      opened: row.updated_at,
      expected: isPublic ? [await expectedMenu()] : [],
      imagesLeft,
    };
  } catch (error) {
    console.error("Saving settings failed:", safeReason(error));
    return failed(again);
  }
}
