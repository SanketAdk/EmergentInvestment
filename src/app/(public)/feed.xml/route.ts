import { rssFeed } from "@/lib/research/feed";
import { listLiveItems } from "@/lib/research/live";

// Public: it reads as a visitor. Never stored, like the lists it is made from.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const lists = await Promise.all([listLiveItems("article"), listLiveItems("document")]);
  return new Response(rssFeed(lists.flat()), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "no-store" },
  });
}
