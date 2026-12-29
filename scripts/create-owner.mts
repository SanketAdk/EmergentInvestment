// Creates the first owner. Run it with: npm run owner:create
import { normalizeEmail } from "../src/lib/auth/identifier.ts";
import { temporaryPassword } from "../src/lib/auth/temporary-password.ts";
import { ask, connect, run, showOnce } from "./owner-tools.mts";

await run(async () => {
  const admin = await connect();

  const existing = await admin.from("profiles").select("id").eq("role", "owner").limit(1);
  if (existing.error) throw new Error(`The accounts could not be read (${existing.error.code}).`);
  if (existing.data.length > 0) {
    throw new Error("There is already an owner. Nothing was changed.");
  }

  const name = (await ask("Owner's full name:")).replace(/\s+/g, " ");
  if (!name) throw new Error("A name is needed. Nothing was changed.");
  console.log("Use a private address, not the company address shown on the site.");
  const email = normalizeEmail(await ask("Owner's private email:"));
  if (!email) throw new Error("This is not an email address. Nothing was changed.");
  if ((await ask(`Create the owner ${name}, ${email}? Type yes:`)) !== "yes") {
    throw new Error("Stopped. Nothing was changed.");
  }

  const password = temporaryPassword();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(`The account was not created (${created.error.code}).`);
  const { id } = created.data.user;

  const profile = await admin
    .from("profiles")
    .insert({ id, role: "owner", full_name: name, email, must_change_password: true });
  if (profile.error) {
    const removed = await admin.auth.admin.deleteUser(id);
    throw new Error(
      `The profile was not created (${profile.error.code}). ${
        removed.error ? `Remove the Auth user ${id} by hand.` : "The account was removed again."
      }`,
    );
  }
  const log = await admin
    .from("activity_log")
    .insert({ action: "owner.created", target_id: id, target_label: name });
  if (log.error) console.log("It could not be written to the activity log.");

  showOnce(password);
  console.log("Next: log in at /admin, choose a new password and set up the authenticator.");
});
