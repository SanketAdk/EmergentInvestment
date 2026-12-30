import { cookies } from "next/headers";
import { z } from "zod";
import { readSession } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/auth/types";
import { isFromThisSite } from "@/lib/from-this-site";
import { visitorAddress } from "@/lib/supabase/visitor-address";
import { countVisit, isRobot } from "@/lib/traffic/count";

const body = z.strictObject({ path: z.string().regex(/^\/[a-z0-9/-]{0,120}$/) });
const mostBytes = 300;

/** The same answer to everything, also when nothing was counted. */
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** Only a browser with a session is asked who it is, so a visitor costs no such check. */
async function isStaff(): Promise<boolean> {
  const hasSession = (await cookies()).getAll().some(({ name }) => /^sb-.*-auth-token/.test(name));
  if (!hasSession) return false;
  const session = await readSession();
  return (
    session.state === "unavailable" ||
    (session.state === "signed-in" && isStaffRole(session.caller.role))
  );
}

/**
 * PUBLIC on purpose: every public page reports here that it was shown. It takes
 * the address of the page and nothing else, sets no cookie for a visitor, and
 * answers nothing.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isFromThisSite(request)) return done();
  const userAgent = request.headers.get("user-agent");
  if (isRobot(userAgent) || Number(request.headers.get("content-length")) > mostBytes) return done();
  const text = await request.text().catch(() => "");
  if (text.length > mostBytes) return done();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return done();
  }
  const visit = body.safeParse(raw);
  if (!visit.success || (await isStaff())) return done();
  await countVisit(visit.data.path, { address: visitorAddress(request.headers), userAgent });
  return done();
}
