import { z } from "zod";
import { listLiveItems } from "@/lib/research/live";

// PUBLIC: it reads as a visitor. Never stored, so that an item made exclusive is
// gone from every page at once. The dot keeps it apart from the owner's pages.
export const dynamic = "force-dynamic";

const query = z.object({
  kind: z.enum(["article", "document"]),
  count: z.coerce.number().int().min(1).max(10),
});
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request): Promise<Response> {
  const asked = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!asked.success) return Response.json([], { status: 400, headers });
  try {
    const items = await listLiveItems(asked.data.kind, asked.data.count);
    return Response.json(items, { headers });
  } catch (error) {
    // Our own message, without anything private in it.
    console.error(error instanceof Error ? error.message : "The newest items could not be read.");
    return Response.json([], { status: 503, headers });
  }
}
