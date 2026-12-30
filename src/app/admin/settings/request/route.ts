import { refuseUnlessStaff } from "@/lib/auth/staff-request";
import { settingsCommand, type SettingsReply } from "@/lib/settings/commands";
import { saveSettings } from "@/lib/settings/save";

const status: Record<SettingsReply["result"], number> = {
  done: 200,
  problems: 422,
  "signed-out": 401,
  failed: 500,
};

/** It never redirects, so that a screen whose session has ended keeps what was typed. */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseUnlessStaff(request);
  if (refusal) return refusal;
  const parsed = settingsCommand.safeParse(await request.json().catch(() => null));
  const reply: SettingsReply = parsed.success
    ? await saveSettings(parsed.data.group, parsed.data.opened, parsed.data.value)
    : { result: "failed", message: "It did not finish. Load the page again." };
  return Response.json(reply, { status: parsed.success ? status[reply.result] : 400 });
}
