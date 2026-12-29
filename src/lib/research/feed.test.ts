import { describe, expect, it } from "vitest";
import { structuredData } from "@/components/structured-data";
import { rssFeed } from "./feed";

const item = (title: string, date = "2020-01-31") => ({
  id: title,
  title,
  date,
  summary: "TEST <b>summary</b> & more",
  href: "/insights/test",
});

describe("the RSS feed", () => {
  it("shows typed text as text", () => {
    const feed = rssFeed([item('</title><script>alert("1")</script>\u0000')]);
    expect(feed).not.toContain("<script>");
    expect(feed).not.toContain("\u0000");
    expect(feed).toContain("&lt;/title&gt;&lt;script&gt;");
    expect(feed).toContain("TEST &lt;b&gt;summary&lt;/b&gt; &amp; more");
    expect(feed).toContain("<link>https://emergentinvestment.com/insights/test</link>");
  });

  it("begins with the newest, uses the day in Kathmandu, and holds at most 50", () => {
    const feed = rssFeed([item("TEST old"), item("TEST new", "2021-01-31")]);
    expect(feed.indexOf("TEST new")).toBeLessThan(feed.indexOf("TEST old"));
    expect(feed).toContain("Thu, 30 Jan 2020 18:15:00 GMT");
    expect(rssFeed(Array.from({ length: 60 }, (_, n) => item(`TEST ${n}`))).match(/<item>/g)).toHaveLength(50);
  });
});

it("search data cannot end its own script", () => {
  const text = structuredData({ name: "</script><script>alert(1)</script>" });
  expect(text).not.toContain("<");
  expect(JSON.parse(text)).toMatchObject({ name: "</script><script>alert(1)</script>" });
});
