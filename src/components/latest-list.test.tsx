import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LatestList, latestMessage } from "./latest-list";

describe("the newest items", () => {
  it("say that they are loading, before any script has run", () => {
    const html = renderToStaticMarkup(<LatestList kind="article" count={3} underHeading />);
    expect(html).toContain("Loading the newest insights");
    expect(html).toContain('role="status"');
  });

  it("explain an empty list and a failure in different words", () => {
    expect(latestMessage("document", [])).toBe("There are no documents yet.");
    expect(latestMessage("article", "failed")).toContain("could not be loaded");
  });
});
