"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { LoggedOut } from "./logged-out";
import { send } from "./send";

/** Always there at the end of the list, for when a visitor reports an old page. */
export function RefreshSite() {
  const [reply, setReply] = useState<Awaited<ReturnType<typeof send>> | null>(null);
  const [working, setWorking] = useState(false);
  const hydrated = useHydrated();

  async function press() {
    setWorking(true);
    setReply(await send({ do: "refresh" }));
    setWorking(false);
  }

  return (
    <div className="space-y-4">
      {working ? null : reply?.result === "signed-out" ? (
        <LoggedOut then="press “Refresh the site” again" />
      ) : reply?.result === "done" && reply.imagesLeft ? (
        <Notice
          tone="error"
          title="The pages are refreshed, but an image that no page shows is still public. Try again."
        />
      ) : reply?.result === "done" ? (
        <Notice tone="done" title="Refreshed. Every page is made again on its next visit." />
      ) : reply ? (
        <Notice tone="error" title="The site could not be refreshed. Try again." />
      ) : null}
      <Button variant="outline" size="small" working={working} disabled={!hydrated} onClick={press}>
        Refresh the site
      </Button>
    </div>
  );
}
