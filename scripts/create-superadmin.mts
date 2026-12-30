// Creates the superadmin. Run it with: npm run superadmin:create
import { randomUUID } from "node:crypto";
import { normalizeEmail, normalizeUsername } from "../src/lib/auth/identifier.ts";
import { temporaryPassword } from "../src/lib/auth/temporary-password.ts";
import { ask, connect, run, showOnce } from "./terminal-tools.mts";

await run(async () => {
  const admin = await connect();

  const existing = await admin.from("profiles").select("id").eq("role", "superadmin").limit(1);
  if (existing.error) throw new Error(`The accounts could not be read (${existing.error.code}).`);
  if (existing.data.length > 0) {
    throw new Error("There is already a superadmin. Nothing was changed.");
  }

  const name = (await ask("Superadmin's full name:")).replace(/\s+/g, " ");
  if (!name) throw new Error("A name is needed. Nothing was changed.");
  console.log("Not a name that strangers can guess, or they could keep locking the account.");
  const username = normalizeUsername(await ask("Username (3 to 30 letters and digits):"));
  if (!username) throw new Error("This is not a username. Nothing was changed.");
  console.log("An email is not needed. If you give one, use a private address.");
  const typedEmail = await ask("Email, or nothing:");
  const email = typedEmail === "" ? null : normalizeEmail(typedEmail);
  if (typedEmail !== "" && !email) {
    throw new Error("This is not an email address. Nothing was changed.");
  }
  if ((await ask(`Create the superadmin ${name}, ${username}? Type yes:`)) !== "yes") {
    throw new Error("Stopped. Nothing was changed.");
  }

  const id = randomUUID();
  const password = temporaryPassword();
  const created = await admin.auth.admin.createUser({
    id,
    // As for everyone else, nobody can receive mail there.
    email: `${id}@logins.emergentinvestment.com`,
    password,
    email_confirm: true,
  });
  if (created.error) throw new Error(`The account was not created (${created.error.code}).`);

  const profile = await admin.rpc("create_superadmin", {
    new_id: id,
    new_name: name,
    new_username: username,
    new_email: email,
  });
  if (profile.error) {
    const removed = await admin.auth.admin.deleteUser(id);
    const why =
      profile.error.code === "23505"
        ? "That username or email is taken"
        : `The profile was not created (${profile.error.code})`;
    throw new Error(
      `${why}. ${removed.error ? `Remove the Auth user ${id} by hand.` : "The account was removed again."}`,
    );
  }

  showOnce(password);
  console.log("Next: log in at /admin with the username, choose a new password and set up the");
  console.log("authenticator. Then look at Staff.");
});
