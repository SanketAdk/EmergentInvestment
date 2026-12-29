// Shared by create-owner.mts and reset-authenticator.mts. Rabin runs both by
// hand. They work on the project named in the environment, local or hosted.
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Names what is missing or wrong, and never prints a value. */
function required(name: string, ok: (value: string) => boolean, rule: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set.`);
  if (!ok(value)) throw new Error(`${name} ${rule}.`);
  return value;
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });

export async function ask(question: string): Promise<string> {
  return (await prompt.question(`${question} `)).trim();
}

/** Connects with the secret key. For a remote project, its host must be typed first. */
export async function connect() {
  const address = required("SUPABASE_URL", (value) => URL.canParse(value), "must be a web address");
  const key = required(
    "SUPABASE_SECRET_KEY",
    (value) => value.startsWith("sb_secret_"),
    "must start with sb_secret_",
  );
  const { hostname, protocol } = new URL(address);
  if (!localHosts.has(hostname)) {
    if (protocol !== "https:") throw new Error("A remote project must use https.");
    console.log(`\nThis is a REMOTE project: ${hostname}`);
    if ((await ask("Type that address to go on:")) !== hostname) {
      throw new Error("Stopped. Nothing was changed.");
    }
  }
  return createClient(address, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

/** Runs the script and ends with a short message, never a stack trace. */
export async function run(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`\n${error instanceof Error ? error.message : "Something went wrong."}`);
    process.exitCode = 1;
  } finally {
    prompt.close();
  }
}

export function showOnce(password: string): void {
  console.log("\nTemporary password, shown only now and stored nowhere:\n");
  console.log(`    ${password}\n`);
  console.log("The hyphens are part of it. Clear this terminal when you have finished.");
}
