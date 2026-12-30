// Looks at the site before launch, and changes nothing. Run it with: npm run launch:check
// It reads as a visitor, with the publishable key: only what everybody may see.
import { createClient } from "@supabase/supabase-js";
import { checkEnvironment, checkSite, type Finding, type Seen } from "../src/lib/launch/checks.ts";

const say = (title: string, found: Finding[], level: Finding["level"]) => {
  const list = found.filter((finding) => finding.level === level);
  if (list.length === 0) return;
  console.log(`\n${title}`);
  for (const { text } of list) console.log(`  - ${text}`);
};

async function readSite(url: string, key: string): Promise<Seen> {
  const visitor = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const [pages, research, settings] = await Promise.all([
    visitor.from("pages").select("slug, title, sections"),
    visitor
      .from("publications")
      .select("slug, kind, title, summary, category, tags, title_ne, summary_ne, body, body_ne")
      .order("id")
      .limit(1000),
    visitor.from("site_settings").select("key, value"),
  ]);
  const problem = pages.error ?? research.error ?? settings.error;
  if (problem) throw new Error(`The site could not be read (${problem.code || "no answer"}).`);
  return {
    pages: pages.data ?? [],
    research: (research.data ?? []).map(({ slug, kind, ...item }) => ({
      ...item,
      path: `/${kind === "article" ? "insights" : "documents"}/${slug}`,
    })),
    settings: Object.fromEntries((settings.data ?? []).map(({ key: name, value }) => [name, value])),
  };
}

try {
  const found = checkEnvironment(process.env);
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (url && key) {
    console.log(`Looking at ${new URL(url).host} as a visitor.`);
    found.push(...checkSite(await readSite(url, key)));
  }
  say("Must be put right before launch:", found, "stop");
  say("Look at these, and decide:", found, "look");
  const isReady = !found.some(({ level }) => level === "stop");
  console.log(isReady ? "\nNothing stands in the way of the launch." : "\nNot ready yet.");
  if (!isReady) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : "It did not finish.");
  process.exitCode = 1;
}
