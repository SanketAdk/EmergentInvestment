import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "./scripts/local-supabase.mts";

// Tests the production build, so run `npm run build` (or `npm run check`) first.
// Needs local Supabase. Its address and keys come from the CLI and win over
// anything in .env.local, so these tests can never reach a hosted project.
const { apiUrl, publishableKey, secretKey } = localSupabase();

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.mts",
  globalTeardown: "./e2e/global-teardown.mts",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: "line",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000",
    // Never test a development server by accident.
    reuseExistingServer: false,
    env: {
      SUPABASE_URL: apiUrl,
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
      SUPABASE_SECRET_KEY: secretKey,
      LOGIN_THROTTLE_SECRET: "FAKE-only-for-tests-on-this-computer",
      PDF_PASSWORD_KEY: Buffer.from("FAKE-key-only-for-tests-32-bytes").toString("base64"),
      // Every email goes to the catcher of e2e/accounts/mail.mts and never out of
      // this computer. Messages of the contact form have nobody to go to.
      EMAIL_TEST_CATCHER: "http://127.0.0.1:3097/",
      RESEND_API_KEY: "FAKE",
      CONTACT_EMAIL_FROM: "FAKE site <site@example.com>",
      CONTACT_EMAIL_TO: "",
    },
  },
  projects: [
    {
      name: "phone",
      use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 } },
      // These set their own width where it matters. Once is enough.
      testIgnore: ["**/accounts/**", "**/cms/**", "**/research/**", "**/site/**", "**/review/**", "**/attack/**"],
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
});
