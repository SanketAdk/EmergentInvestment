"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonStyle } from "@/components/button";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import type { Reply } from "@/lib/pages/commands";
import type { SavedVersion } from "@/lib/pages/read";
import { LoggedOut } from "./logged-out";
import { send } from "./send";

export function VersionList({ id, versions }: { id: string; versions: readonly SavedVersion[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [working, setWorking] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const newest = versions[0]?.id ?? "";

  async function restore(from: string) {
    setWorking(from);
    const answer = await send({ do: "restore", id, opened: newest, from });
    setReply(answer);
    setWorking("");
    document.getElementById("restore-result")?.scrollIntoView({ block: "nearest" });
    if (answer.result === "done" || answer.result === "saved-elsewhere") router.refresh();
  }

  return (
    <div className="space-y-8">
      <div id="restore-result">
        {reply && !(working && reply.result === "done") ? <Answer reply={reply} editor={`/admin/pages/${id}`} /> : null}
      </div>
      <ol className="divide-y divide-line border-t-2 border-ink">
        {versions.map(({ id: version, savedAt, savedBy, publishedAt }) => (
          <li
            key={version}
            className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-5"
          >
            <div className="min-w-0 wrap-break-word">
              <h2 className="text-lead font-bold">
                {savedAt}
                {version === newest ? " (newest)" : ""}
              </h2>
              <p className="text-small text-muted">
                {savedBy ? `Saved by ${savedBy}.` : "Saved by an account that no longer exists."}
                {publishedAt ? ` Published on ${publishedAt}.` : " Not published."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {/* A full page load: the preview needs its own security settings. */}
              <a
                href={`/admin/pages/${id}/preview?version=${version}`}
                aria-label={`View the version of ${savedAt}`}
                className={buttonStyle("outline", "small")}
              >
                View
              </a>
              {version === newest ? null : (
                <Button
                  size="small"
                  aria-label={`Restore the version of ${savedAt}`}
                  working={working === version}
                  disabled={!hydrated || working !== ""}
                  onClick={() => restore(version)}
                >
                  Restore
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Answer({ reply, editor }: { reply: Reply; editor: string }) {
  switch (reply.result) {
    case "done":
      return (
        <Notice tone="done" title={reply.message}>
          <a href={editor} className="font-bold underline decoration-2 underline-offset-4">
            Open it in the editor
          </a>
        </Notice>
      );
    case "signed-out":
      return <LoggedOut then="press “Restore” again" />;
    case "saved-elsewhere":
      return (
        <Notice tone="error" title="This page was saved somewhere else since you opened this list.">
          <p>Nothing was restored. The list now shows the newest versions. Try again.</p>
        </Notice>
      );
    default:
      return (
        <Notice
          tone="error"
          title={reply.result === "failed" ? reply.message : "It did not finish. Try again."}
        />
      );
  }
}
