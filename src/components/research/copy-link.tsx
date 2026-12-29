"use client";

import { Check, Link2 } from "lucide-react";
import { useState } from "react";

/** Without JavaScript it does nothing, and the address is in the browser's bar anyway. */
export function CopyLink({ address, className }: { address: string; className: string }) {
  const [message, setMessage] = useState("");
  const isCopied = message === "Link copied.";

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setMessage("Link copied.");
    } catch {
      setMessage("Not copied. Copy the address from the top of your browser.");
    }
  }

  return (
    <>
      <button type="button" onClick={copy} aria-label="Copy link" title="Copy link" className={className}>
        {isCopied ? (
          <Check aria-hidden="true" className="size-5" />
        ) : (
          <Link2 aria-hidden="true" className="size-5" />
        )}
      </button>
      <span role="status" className="block max-w-40 text-small">
        {message}
      </span>
    </>
  );
}
