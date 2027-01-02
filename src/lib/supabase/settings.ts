import "server-only";

if (typeof window !== "undefined") {
  throw new Error("Supabase settings must never be loaded in a browser.");
}

/** Its message names the setting and never holds the value, so it is safe to log. */
export class SettingError extends Error {
  override name = "SettingError";
}

const rules = {
  SUPABASE_URL: {
    ok: (value: string) => URL.canParse(value) && /^https?:$/.test(new URL(value).protocol),
    rule: "must be a web address",
  },
  SUPABASE_PUBLISHABLE_KEY: {
    ok: (value: string) => value.startsWith("sb_publishable_"),
    rule: "must start with sb_publishable_",
  },
  // The older service_role key cannot forward a visitor's address.
  SUPABASE_SECRET_KEY: {
    ok: (value: string) => value.startsWith("sb_secret_"),
    rule: "must start with sb_secret_",
  },
  LOGIN_THROTTLE_SECRET: {
    ok: (value: string) => value.length >= 32,
    rule: "must have at least 32 characters",
  },
  PDF_PASSWORD_KEY: {
    ok: (value: string) =>
      /^[A-Za-z0-9+/_-]{43}=?$/.test(value) && Buffer.from(value, "base64").length === 32,
    rule: "must be 32 random bytes in base64",
  },
};

export function setting(name: keyof typeof rules): string {
  const value = process.env[name]?.trim();
  if (!value) throw new SettingError(`${name} is not set. See .env.example.`);
  if (!rules[name].ok(value)) throw new SettingError(`${name} ${rules[name].rule}.`);
  return value;
}
