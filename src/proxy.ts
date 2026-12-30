import { type NextRequest, NextResponse } from "next/server";
import { privateContentSecurityPolicy, privateFilesAddress } from "@/lib/security-headers";
import { safeReason } from "@/lib/supabase/safe-reason";
import { createUserClient } from "@/lib/supabase/user-client";
import { visitorAddress } from "@/lib/supabase/visitor-address";

/**
 * Refreshes the session and sets the headers of the private areas. It is NOT
 * the permission check: every page and action calls requireInvestor() or
 * requireStaff() itself.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = privateContentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === "development",
    request.nextUrl.pathname,
    privateFilesAddress(process.env.SUPABASE_URL),
  );

  // Next.js reads the nonce from the request and puts it on its own scripts.
  const answer = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", policy);
    return NextResponse.next({ request: { headers } });
  };
  let response = answer();

  try {
    const client = createUserClient(
      {
        getAll: () => request.cookies.getAll(),
        setAll(list, cacheHeaders) {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = answer();
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [name, value] of Object.entries(cacheHeaders)) {
            response.headers.set(name, value);
          }
        },
      },
      visitorAddress(request.headers),
    );
    // Reads the session, and refreshes it if it is about to end.
    await client.auth.getClaims();
  } catch (error) {
    // The page will find no session and show the login, or say it is unavailable.
    console.error("The session was not refreshed:", safeReason(error));
  }

  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Keep in step with privatePaths in src/lib/security-headers.ts. Next.js needs
// plain text here, and a unit test compares the two.
export const config = {
  matcher: [
    "/login/:path*",
    "/portal/:path*",
    "/admin/:path*",
    "/investors/:path*",
    "/files/:path*",
  ],
};
