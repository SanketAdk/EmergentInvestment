import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Obviously fake, and different enough to spot in an error message.
const fake = {
  SUPABASE_URL: "https://project.example.com",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_FAKE",
  SUPABASE_SECRET_KEY: "sb_secret_FAKE",
  LOGIN_THROTTLE_SECRET: "FAKE-throttle-secret-of-32-characters",
};

beforeEach(() => {
  vi.resetModules();
  for (const [name, value] of Object.entries(fake)) vi.stubEnv(name, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const load = () => import("./secret");

describe("the secret key module", () => {
  it("refuses to load in a browser", async () => {
    vi.stubGlobal("window", {});
    await expect(load()).rejects.toThrow("must never be loaded in a browser");
  });

  it.each(["SUPABASE_URL", "SUPABASE_SECRET_KEY"])("names %s when it is missing", async (name) => {
    vi.stubEnv(name, "");
    const { forwardingFetch } = await load();
    expect(() => forwardingFetch(null)).toThrow(`${name} is not set`);
  });

  it.each([
    ["SUPABASE_URL", "WRONG-VALUE"],
    ["SUPABASE_SECRET_KEY", "WRONG-VALUE"],
    ["SUPABASE_SECRET_KEY", "sb_publishable_WRONG-VALUE"],
  ])("says what is wrong with %s without printing it", async (name, value) => {
    vi.stubEnv(name, value);
    const { forwardingFetch } = await load();
    let message = "";
    try {
      forwardingFetch(null);
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain(name);
    expect(message).not.toContain("WRONG-VALUE");
  });
});

describe("forwarding the visitor's address", () => {
  async function headersFor(url: string, address: string | null = "192.0.2.1") {
    const sent = vi.fn(async (_input: unknown, _init?: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", sent);
    const { forwardingFetch } = await load();
    await forwardingFetch(address)(url, {
      headers: { apikey: "publishable", Authorization: "Bearer user" },
    });
    return new Headers(sent.mock.calls[0]?.[1]?.headers);
  }

  it.each(["password", "refresh_token"])("sends it with the secret key for %s", async (grant) => {
    const headers = await headersFor(`${fake.SUPABASE_URL}/auth/v1/token?grant_type=${grant}`);
    expect(headers.get("apikey")).toBe(fake.SUPABASE_SECRET_KEY);
    expect(headers.get("Sb-Forwarded-For")).toBe("192.0.2.1");
  });

  it.each([
    `${fake.SUPABASE_URL}/rest/v1/profiles`,
    `${fake.SUPABASE_URL}/auth/v1/user`,
    `${fake.SUPABASE_URL}/auth/v1/token?grant_type=pkce`,
    `${fake.SUPABASE_URL}/rest/v1/token?grant_type=password`,
    "https://elsewhere.example.com/auth/v1/token?grant_type=password",
  ])("never sends the secret key to %s", async (url) => {
    const headers = await headersFor(url);
    expect(headers.get("apikey")).toBe("publishable");
    expect(headers.get("Authorization")).toBe("Bearer user");
    expect(headers.has("Sb-Forwarded-For")).toBe(false);
  });

  it("sends no address when there is none to trust", async () => {
    const headers = await headersFor(
      `${fake.SUPABASE_URL}/auth/v1/token?grant_type=password`,
      null,
    );
    expect(headers.has("Sb-Forwarded-For")).toBe(false);
  });
});

describe("what login attempts are counted against", () => {
  const loadThrottle = () => import("@/lib/auth/throttle");

  it("is the same however the account is typed", async () => {
    const { typedAccount } = await loadThrottle();
    expect(typedAccount(" A@Example.com ")).toBe(typedAccount("a@example.com"));
    expect(typedAccount("980-000-0000")).toBe(typedAccount("+977 9800000000"));
    expect(typedAccount(" Nonsense ")).toBe(typedAccount("nonsense"));
  });

  it("is keyed, readable by nobody, and separate for each entrance", async () => {
    const { attemptKeys } = await loadThrottle();
    const investor = attemptKeys("investor-login", "a@example.com", "192.0.2.1");
    const owner = attemptKeys("owner-login", "a@example.com", "192.0.2.1");
    expect(investor.account_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(investor.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(owner.account_hash).not.toBe(investor.account_hash);
    expect(owner.ip_hash).toBe(investor.ip_hash);

    vi.stubEnv("LOGIN_THROTTLE_SECRET", "ANOTHER-throttle-secret-of-32-characters");
    expect(attemptKeys("investor-login", "a@example.com", "192.0.2.1")).not.toEqual(investor);
  });

  it("needs a long enough secret", async () => {
    vi.stubEnv("LOGIN_THROTTLE_SECRET", "too-short");
    const { attemptKeys } = await loadThrottle();
    expect(() => attemptKeys("code", "x", null)).toThrow(/^LOGIN_THROTTLE_SECRET must have/);
  });
});
