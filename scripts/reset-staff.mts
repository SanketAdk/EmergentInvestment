// For a superadmin or owner who has lost their password or every authenticator.
// Run it with: npm run staff:reset. Employees are reset on the site, under Staff.
import { temporaryPassword } from "../src/lib/auth/temporary-password.ts";
import { ask, connect, run, showOnce } from "./terminal-tools.mts";

type Person = { id: string; role: string; full_name: string };

await run(async () => {
  const admin = await connect();

  const role = await ask("Whose account, superadmin or owner?");
  if (role !== "superadmin" && role !== "owner") throw new Error("Stopped. Nothing was changed.");
  const found = await admin.from("profiles").select("id, role, full_name").eq("role", role);
  if (found.error) throw new Error(`The accounts could not be read (${found.error.code}).`);
  const [person, ...others] = found.data as Person[];
  if (!person || others.length > 0) {
    throw new Error(`Expected one ${role} and found ${found.data.length}. Nothing was changed.`);
  }

  console.log("\nLost the password: type password. The authenticator stays.");
  console.log("Lost the authenticator: type authenticator. The password is replaced too.");
  const what = await ask("What was lost?");
  if (what !== "password" && what !== "authenticator") {
    throw new Error("Stopped. Nothing was changed.");
  }
  console.log(`\nThis logs ${person.full_name}, the ${role}, out everywhere and sets a temporary password.`);
  if (what === "authenticator") console.log("It also removes every authenticator.");
  console.log("Nothing on the site changes. Only do this if you are sure who is asking.");
  if ((await ask("Type reset to go on:")) !== "reset") {
    throw new Error("Stopped. Nothing was changed.");
  }

  // The database locks the account first. If this stops halfway, the old password
  // opens nothing but the change of it. It is safe to run again.
  const again = "Run this again to finish.";
  const lock = async (remove: boolean, isSecond: boolean) => {
    const { error } = await admin.rpc("reset_manager", {
      target: person.id,
      remove_authenticators: remove,
      is_second: isSecond,
    });
    if (error) throw new Error(`The account was not reset (${error.code}). ${again}`);
  };
  await lock(what === "authenticator", false);
  const password = temporaryPassword();
  const changed = await admin.auth.admin.updateUserById(person.id, { password });
  if (changed.error) throw new Error(`The password was not changed (${changed.error.code}). ${again}`);
  await lock(false, true);

  showOnce(password);
  console.log(
    what === "authenticator"
      ? "Next: log in, choose a new password and set up a new authenticator."
      : "Next: log in with the code from the authenticator, and choose a new password.",
  );
});
