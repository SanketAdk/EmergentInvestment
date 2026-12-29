"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonStyle } from "@/components/button";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import type { Reply } from "@/lib/pages/commands";
import type { ListedPage } from "@/lib/pages/read";
import { stateLabels } from "@/lib/pages/state";
import { LoggedOut } from "./logged-out";
import { send } from "./send";
import { SiteCheck } from "./site-check";

type Item = ListedPage & { path: string; isHome: boolean };

export function PageList({ pages }: { pages: readonly Item[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [working, setWorking] = useState("");
  const [reply, setReply] = useState<{ round: number; reply: Reply } | null>(null);

  async function hide(id: string, hidden: boolean) {
    setWorking(id);
    const answer = await send({ do: "hide", id, hidden });
    setReply((last) => ({ round: (last?.round ?? 0) + 1, reply: answer }));
    setWorking("");
    if (answer.result === "done") router.refresh();
  }

  return (
    <div className="space-y-8">
      {/* An older "done" must not look like the answer to what is running now. */}
      {reply && !(working && reply.reply.result === "done") ? <Answer key={reply.round} reply={reply.reply} /> : null}
      <ul className="divide-y divide-line border-t-2 border-ink">
        {pages.map(({ id, title, path, isHome, state, savedAt }) => (
          <li
            key={id}
            className="grid gap-x-8 gap-y-3 py-6 wrap-break-word md:grid-cols-[2fr_2fr_auto] md:items-center"
          >
            <div className="min-w-0">
              <h2 className="text-title font-bold">{title}</h2>
              <p className="text-small text-muted">{isHome ? "/ (home page)" : path}</p>
            </div>
            <div className="min-w-0">
              <p className="font-bold">{stateLabels[state]}</p>
              <p className="text-small text-muted">Last saved: {savedAt}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {/* A full page load, so that the Back button asks before leaving the editor. */}
              <a
                href={`/admin/pages/${id}`}
                aria-label={`Edit ${title}`}
                className={buttonStyle("solid", "small")}
              >
                Edit
              </a>
              {isHome ? null : (
                <>
                  {state === "draft" ? null : (
                    <Button
                      variant="outline"
                      size="small"
                      aria-label={state === "hidden" ? `Show ${title}` : `Hide ${title}`}
                      working={working === id}
                      disabled={!hydrated || working !== ""}
                      onClick={() => hide(id, state !== "hidden")}
                    >
                      {state === "hidden" ? "Show" : "Hide"}
                    </Button>
                  )}
                  <a
                    href={`/admin/pages/${id}/settings`}
                    aria-label={`Change address or delete ${title}`}
                    className={buttonStyle("outline", "small")}
                  >
                    Change address or delete
                  </a>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Answer({ reply }: { reply: Reply }) {
  if (reply.result === "done") {
    return <SiteCheck reply={reply} />;
  }
  if (reply.result === "signed-out") return <LoggedOut then="press the button again" />;
  return (
    <Notice
      tone="error"
      title={reply.result === "failed" ? reply.message : "It did not finish. Load the page again."}
    />
  );
}
