import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { safeReason } from "./safe-reason";
import { setting } from "./settings";

// No cache option on purpose: `no-store` would make every public page dynamic,
// and without an option Next.js 16 does not keep the answer beyond the page.
const withTimeLimit: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(8_000) });

/**
 * Reads what a visitor may read, as a visitor: no cookies and no secret key. So
 * a page made with it and stored for everyone can never hold anything private.
 */
export function visitorClient() {
  return createClient<Database>(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    // The visitor is waiting, so say at once that the page is unavailable.
    db: { retry: false },
    global: { fetch: withTimeLimit },
  });
}

/** Never treat a failure as "no such page" or "no menu": that answer would be stored. */
export function unavailable(error: unknown): never {
  throw new Error(`A public page could not be read: ${safeReason(error)}`);
}
