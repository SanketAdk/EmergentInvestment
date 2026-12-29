// For an owner who has lost every authenticator. Run it with: npm run owner:reset
import { temporaryPassword } from "../src/lib/auth/temporary-password.ts";
import { ask, connect, run, showOnce } from "./owner-tools.mts";

await run(async () => {
  const admin = await connect();

  const owners = await admin.from("profiles").select("id, full_name").eq("role", "owner");
  if (owners.error) throw new Error(`The accounts could not be read (${owners.error.code}).`);
  const [owner, ...others] = owners.data;
  if (!owner || others.length > 0) {
    throw new Error(`Expected one owner and found ${owners.data.length}. Nothing was changed.`);
  }
  const { id, full_name: name } = owner as { id: string; full_name: string };

  console.log(`\nThis logs ${name} out everywhere, removes every authenticator and sets a`);
  console.log("temporary password. Only do this if you are sure who is asking.");
  if ((await ask("Type reset to go on:")) !== "reset") {
    throw new Error("Stopped. Nothing was changed.");
  }

  // The password first. If this stops halfway, the old password must not be
  // enough to register a new authenticator. It is safe to run again.
  const again = "Run this again to finish.";
  const flagged = await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
  if (flagged.error) throw new Error(`The profile was not updated (${flagged.error.code}). ${again}`);
  const password = temporaryPassword();
  const changed = await admin.auth.admin.updateUserById(id, { password });
  if (changed.error) throw new Error(`The password was not changed (${changed.error.code}). ${again}`);
  const ended = await admin.rpc("end_sessions", { user_id: id });
  if (ended.error) throw new Error(`The sessions were not ended (${ended.error.code}). ${again}`);

  const listed = await admin.auth.admin.mfa.listFactors({ userId: id });
  if (listed.error) {
    throw new Error(`The authenticators could not be read (${listed.error.code}). ${again}`);
  }
  for (const factor of listed.data.factors) {
    const removed = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: id });
    if (removed.error) {
      throw new Error(`An authenticator was not removed (${removed.error.code}). ${again}`);
    }
  }
  const log = await admin
    .from("activity_log")
    .insert({ action: "owner.authenticator-reset", target_id: id, target_label: name });
  if (log.error) console.log("It could not be written to the activity log.");

  showOnce(password);
  console.log("Next: log in, choose a new password and set up a new authenticator.");
});
