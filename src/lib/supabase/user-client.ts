import "server-only";
import { type CookieMethodsServer, createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { describeDevice } from "@/lib/activity/device";
import type { Database } from "@/lib/database.types";
import { forwardingFetch } from "./secret";
import { setting } from "./settings";
import { visitorAddress } from "./visitor-address";

/** Acts as the signed-in user, so the database applies its rules. New for every request. */
export function createUserClient(
  cookieMethods: CookieMethodsServer,
  address: string | null,
  device?: string,
) {
  return createServerClient<Database>(
    setting("SUPABASE_URL"),
    setting("SUPABASE_PUBLISHABLE_KEY"),
    {
      cookies: cookieMethods,
      cookieOptions: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
      global: {
        fetch: forwardingFetch(address),
        // The database copies it into the record of what staff do.
        headers: device ? { "x-staff-device": device } : {},
      },
    },
  );
}

/** For pages and server actions. */
export async function userClient() {
  const store = await cookies();
  const sent = await headers();
  return createUserClient(
    {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // A page cannot set cookies. src/proxy.ts has already refreshed the session.
        }
      },
    },
    visitorAddress(sent),
    describeDevice(sent.get("user-agent")),
  );
}

/** For checking a password. It keeps its session in memory and sets no cookie. */
export function passwordClient(address: string | null) {
  return createClient<Database>(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: forwardingFetch(address) },
  });
}
