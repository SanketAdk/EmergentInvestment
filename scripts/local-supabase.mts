// Shared by the seed script and the access tests. Local database only.
import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export type LocalSupabase = {
  apiUrl: string;
  dbUrl: string;
  publishableKey: string;
  secretKey: string;
};

const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Stops anything here from ever touching a hosted project. */
export function requireLocal(address: string): string {
  if (!localHosts.has(new URL(address).hostname)) {
    throw new Error("Refused: this address is not on this computer.");
  }
  return address;
}

let cached: LocalSupabase | undefined;

/** Asks the CLI for the address and keys, so none are kept in a file. */
export function localSupabase(): LocalSupabase {
  if (cached) return cached;
  let output: string;
  try {
    output = execFileSync("npx", ["--no-install", "supabase", "status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Local Supabase is not running. Start it with: npm run db:start");
  }
  const values = JSON.parse(output.slice(output.indexOf("{"))) as Record<string, string>;
  const pick = (...names: string[]): string => {
    for (const name of names) {
      const value = values[name];
      if (value) return value;
    }
    // Names only: the values include keys.
    throw new Error(`No ${names[0]} in supabase status. It has: ${Object.keys(values).join(", ")}`);
  };
  cached = {
    apiUrl: requireLocal(pick("API_URL")),
    dbUrl: requireLocal(pick("DB_URL")),
    publishableKey: pick("PUBLISHABLE_KEY", "ANON_KEY"),
    secretKey: pick("SECRET_KEY", "SERVICE_ROLE_KEY"),
  };
  return cached;
}

/** Quotes a value for SQL. For our own test values only. */
export function lit(value: string | null): string {
  return value === null ? "null" : `'${value.replaceAll("'", "''")}'`;
}

/** Runs SQL as the database owner, past every policy, and returns the raw output. */
export function runSql(sql: string): string {
  return execFileSync(
    "psql",
    [localSupabase().dbUrl, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"],
    { encoding: "utf8", input: sql },
  ).trim();
}

/** Runs one select and returns its rows. */
export function queryRows<Row>(select: string): Row[] {
  return JSON.parse(
    runSql(`select coalesce(json_agg(r), '[]'::json) from (${select}) r;`),
  ) as Row[];
}

const noStoredSession = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
};

/** Uses the secret key. */
export function adminClient() {
  const { apiUrl, secretKey } = localSupabase();
  return createClient(apiUrl, secretKey, { auth: noStoredSession });
}

/** Uses the publishable key: a visitor, until someone signs in with it. */
export function visitorClient() {
  const { apiUrl, publishableKey } = localSupabase();
  return createClient(apiUrl, publishableKey, { auth: noStoredSession });
}

/** Sends one fixed token and never refreshes it, like a session left open. */
export function tokenClient(token: string) {
  const { apiUrl, publishableKey } = localSupabase();
  return createClient(apiUrl, publishableKey, { accessToken: async () => token });
}

const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ";
const digits = "23456789";

/** 20 characters, always with at least one letter and one digit. */
export function randomPassword(): string {
  const from = (set: string) => set.charAt(randomInt(set.length));
  return from(letters) + from(digits) + Array.from({ length: 18 }, () => from(letters + digits)).join("");
}

export type NewProfile = {
  id: string;
  role: "superadmin" | "owner" | "employee" | "investor";
  name: string;
  username?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: "active" | "disabled";
  mustChange?: boolean;
};

/**
 * Adds a profile for a test, as the database owner. Only the limit on the number
 * of staff is off, and only inside this one transaction: a computer that already
 * has an owner must be able to run the tests. The limit has tests of its own.
 */
export function insertProfile(person: NewProfile): void {
  const { id, role, name, username = null, email = null, phone = null } = person;
  const { status = "active", mustChange = false } = person;
  runSql(`
    begin;
    alter table public.profiles disable trigger profiles_limit_staff;
    insert into public.profiles
      (id, role, full_name, username, email, phone, status, must_change_password)
    values (${[id, role, name, username, email, phone, status].map(lit).join(", ")}, ${mustChange});
    alter table public.profiles enable trigger profiles_limit_staff;
    commit;
  `);
}

/** Changes a profile past every rule but the limit and the checks of the table. */
export function changeProfile(id: string, change: { status?: string; must_change_password?: boolean }): void {
  const values = Object.entries(change).map(([column, value]) => `${column} = ${lit(String(value))}`);
  runSql(`update public.profiles set ${values.join(", ")} where id = ${lit(id)};`);
}

/** Switches only the limit on the number of staff, for a test that adds one on the site. */
export function limitStaff(on: boolean): void {
  runSql(`alter table public.profiles ${on ? "enable" : "disable"} trigger profiles_limit_staff;`);
}
