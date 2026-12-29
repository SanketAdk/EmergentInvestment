"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { Notice } from "@/components/notice";
import type { Expected } from "@/lib/pages/commands";
import { LoggedOut } from "./logged-out";
import { send, siteShows } from "./send";

type Props = { message: string; expected?: readonly Expected[] };

/**
 * Says that a change is done, then checks that visitors get it. Give it a new
 * `key` for each change, so that it looks again.
 */
export function SiteCheck({ message, expected = [] }: Props) {
  const [shows, setShows] = useState<boolean | null>(expected.length === 0 ? true : null);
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
    setShows(null);
    setProblem("");
    const reply = await send({ do: "refresh" });
    if (reply.result === "done") return setRound((count) => count + 1);
    setProblem(reply.result === "signed-out" ? "signed-out" : "failed");
    setShows(false);
  }

  if (shows === false) {
    return (
      <div className="space-y-4">
        <Notice tone="error" title={`${message} But the site may not show it yet.`}>
          <p>Your change is saved. Visitors may still get the older page for a while.</p>
          {problem === "failed" ? <p>The site could not be refreshed. Try again.</p> : null}
        </Notice>
        {problem === "signed-out" ? <LoggedOut then="press “Refresh the site” again" /> : null}
        <Button onClick={refreshSite}>Refresh the site</Button>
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
