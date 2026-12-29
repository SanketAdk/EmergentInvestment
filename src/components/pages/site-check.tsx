"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { Notice } from "@/components/notice";
import type { Expected, Reply } from "@/lib/pages/commands";
import { LoggedOut } from "./logged-out";
import { send, siteShows } from "./send";

type Props = { reply: Extract<Reply, { result: "done" }> };

const none: Expected[] = [];

/**
 * Says that a change is done, then checks that visitors get it. Give it a new
 * `key` for each change, so that it looks again.
 */
export function SiteCheck({ reply: { message, expected = none, imagesLeft = false } }: Props) {
  const [shows, setShows] = useState<boolean | null>(expected.length === 0 ? true : null);
  const [isImageLeft, setIsImageLeft] = useState(imagesLeft);
  const [working, setWorking] = useState(false);
  const [round, setRound] = useState(0);
  const [problem, setProblem] = useState<"" | "signed-out" | "failed">("");

  useEffect(() => {
    if (expected.length === 0) return;
    let isCurrent = true;
    void siteShows(expected).then((answer) => {
      if (isCurrent) setShows(answer);
    });
    return () => {
      isCurrent = false;
    };
  }, [expected, round]);

  async function refreshSite() {
    setWorking(true);
    setProblem("");
    const reply = await send({ do: "refresh" });
    setWorking(false);
    if (reply.result !== "done") {
      return setProblem(reply.result === "signed-out" ? "signed-out" : "failed");
    }
    setIsImageLeft(reply.imagesLeft ?? false);
    if (expected.length === 0) return;
    setShows(null);
    setRound((count) => count + 1);
  }

  // Before anything that sounds finished: the page may be gone, but its image is not.
  if (isImageLeft) {
    return (
      <div className="space-y-4">
        <Notice tone="error" title="Not finished: an image that was on the site is still public.">
          <p>{message}</p>
          <p>
            But an image that no page shows now could not be removed. Anyone who has its address can
            still open it.
          </p>
          {problem === "failed" ? <p>It did not work this time. Try again.</p> : null}
        </Notice>
        {problem === "signed-out" ? <LoggedOut then="press “Try again” again" /> : null}
        <Button working={working} onClick={refreshSite}>
          Try again
        </Button>
      </div>
    );
  }

  if (shows === false) {
    return (
      <div className="space-y-4">
        <Notice tone="error" title={`${message} But the site may not show it yet.`}>
          <p>Your change is saved. Visitors may still get the older page for a while.</p>
          {problem === "failed" ? <p>The site could not be refreshed. Try again.</p> : null}
        </Notice>
        {problem === "signed-out" ? <LoggedOut then="press “Refresh the site” again" /> : null}
        <Button working={working} onClick={refreshSite}>
          Refresh the site
        </Button>
      </div>
    );
  }
  return (
    <Notice tone="done" title={message}>
      {expected.length === 0 ? null : shows ? (
        <p>The site is up to date.</p>
      ) : (
        <p>Checking that the site is up to date…</p>
      )}
    </Notice>
  );
}
