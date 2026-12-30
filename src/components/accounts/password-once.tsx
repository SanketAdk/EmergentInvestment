"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/button";
import { Notice } from "@/components/notice";

type Props = { name: string; password: string };

/**
 * The only place a temporary password is ever shown. It lives in this page's
 * memory alone: not in the address, storage, cookies or any log. Leaving the
 * page removes it, also from the copy a browser keeps for its Back button.
 */
export function PasswordOnce({ name, password }: Props) {
  const [shown, setShown] = useState(true);
  const [copied, setCopied] = useState<"yes" | "no">();

  useEffect(() => {
    const hide = () => flushSync(() => setShown(false));
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, []);

  if (!shown) return <Notice title="The password is no longer shown." />;

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  return (
    <div className="space-y-6">
      <Notice title={`Temporary password for ${name}`}>
        <p data-testid="temporary-password" translate="no" className="my-4 text-title font-bold break-all">
          {password}
        </p>
        <p>
          It will not be shown again. Give it to them now, by phone or in person. The hyphens are part
          of it.
        </p>
      </Notice>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={copy}>Copy password</Button>
        <Button variant="outline" onClick={() => setShown(false)}>
          Hide it now
        </Button>
        <p role="status" className="text-small font-bold">
          {copied === "yes" ? "Copied." : null}
          {copied === "no" ? "It could not be copied. Select it and copy it by hand." : null}
        </p>
      </div>
    </div>
  );
}
