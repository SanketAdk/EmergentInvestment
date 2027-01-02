"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useHydrated } from "@/components/accounts/hydrated";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { Notice } from "@/components/notice";
import { LoggedOut } from "@/components/pages/logged-out";
import type { PasswordReply, PasswordRequest } from "@/lib/pdf-copies/password-requests";

type Props = {
  item: string;
  /** The PDF that is chosen in the editor. */
  file: string;
  exists: boolean;
  onMade: () => void;
};

type Task = "show" | "copy" | "change";

const shownForMs = 30_000;
const question =
  "Make a new password for this PDF?\n\nCopies already downloaded still open with the old password. New downloads use the new one. You have to tell your investors the new password.";
const noAnswer: PasswordReply = {
  result: "failed",
  message: "There was no clear answer. Check your connection and try again.",
};

async function ask(request: PasswordRequest): Promise<PasswordReply> {
  try {
    const response = await fetch("/investors/research/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    return (await response.json()) as PasswordReply;
  } catch {
    return noAnswer;
  }
}

/**
 * The password that opens every investor's copy of this PDF. It comes from the
 * server only after a press, stays in the memory of this page, and is hidden
 * again after half a minute or when the page is left.
 */
export function PdfPassword({ item, file, exists, onMade }: Props) {
  const hydrated = useHydrated();
  const [working, setWorking] = useState(false);
  const [password, setPassword] = useState<string>();
  const [message, setMessage] = useState<{ tone: "done" | "error"; text: string }>();
  const [signedOut, setSignedOut] = useState(false);
  /** What to go on with once a code was passed. */
  const [waiting, setWaiting] = useState<Task>();
  const [wrongCode, setWrongCode] = useState<string>();
  const box = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    if (!password) return;
    const hide = () => flushSync(() => setPassword(undefined));
    const timer = setTimeout(hide, shownForMs);
    window.addEventListener("pagehide", hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", hide);
    };
  }, [password]);

  useEffect(() => {
    if (waiting) box.current?.querySelector<HTMLInputElement>("#pdf-code")?.focus();
  }, [waiting]);

  async function send(request: PasswordRequest): Promise<PasswordReply> {
    setWorking(true);
    setMessage(undefined);
    setSignedOut(false);
    const reply = await ask(request);
    setWorking(false);
    if (reply.result === "signed-out") setSignedOut(true);
    if (reply.result === "failed") setMessage({ tone: "error", text: reply.message });
    return reply;
  }

  async function create() {
    if ((await send({ do: "create", item, file })).result === "done") onMade();
  }

  async function run(task: Task) {
    const reply = await send({ do: task, item });
    if (reply.result === "needs-code") return setWaiting(task);
    setWaiting(undefined);
    if (reply.result !== "done") return;
    if (task === "change") {
      setPassword(undefined);
      return setMessage({
        tone: "done",
        text: "New downloads use a new password now. Copies already downloaded still open with the old one.",
      });
    }
    if (task === "show") return setPassword(reply.password);
    try {
      await navigator.clipboard.writeText(reply.password ?? "");
      setMessage({ tone: "done", text: "Copied, with its dashes." });
    } catch {
      // Some browsers copy only right after a press. Then it can be done by hand.
      setPassword(reply.password);
      setMessage({ tone: "error", text: "It could not be copied. Select it here and copy it by hand." });
    }
  }

  async function passCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const task = waiting;
    const code = String(new FormData(event.currentTarget).get("pdf-code") ?? "");
    setWrongCode(undefined);
    const reply = await send({ do: "code", code });
    if (reply.result === "wrong-code") return setWrongCode(reply.message);
    if (reply.result === "done" && task) await run(task);
  }

  const off = !hydrated || working;
  return (
    <fieldset ref={box} className="max-w-text border-2 border-control p-4">
      <legend className="px-2 font-bold">Password of the PDF</legend>
      <div className="space-y-4">
        {exists ? (
          <p>
            Each investor downloads a copy with their name on every page. One password opens every
            copy. Send the password separately from the link, for example by phone.
          </p>
        ) : (
          <p>
            This PDF has no password yet, so no investor can download it. Press “Create password”.
          </p>
        )}
        {password ? (
          <div className="border-2 border-ink p-4">
            <p
              data-testid="pdf-password"
              translate="no"
              className="text-title font-bold break-all select-all"
            >
              {password}
            </p>
            <p className="mt-2 text-small">
              The dashes are part of the password. It is hidden again after 30 seconds.
            </p>
          </div>
        ) : null}
        {message ? <Notice tone={message.tone} title={message.text} /> : null}
        {signedOut ? <LoggedOut then="press the button again" /> : null}
        {waiting ? (
          <form onSubmit={passCode} className="space-y-4">
            <FormField
              name="pdf-code"
              label="Code from your authenticator app"
              hint="Needed again after 10 minutes. 6 digits."
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              error={wrongCode}
              required
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="small" working={working}>
                Continue
              </Button>
              <Button size="small" variant="outline" disabled={working} onClick={() => setWaiting(undefined)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            {!exists ? (
              <Button size="small" disabled={off} onClick={create}>
                Create password
              </Button>
            ) : (
              <>
                {password ? (
                  <Button size="small" variant="outline" onClick={() => setPassword(undefined)}>
                    Hide password
                  </Button>
                ) : (
                  <Button size="small" variant="outline" disabled={off} onClick={() => run("show")}>
                    Show password
                  </Button>
                )}
                <Button size="small" variant="outline" disabled={off} onClick={() => run("copy")}>
                  Copy password
                </Button>
                <Button
                  size="small"
                  variant="outline"
                  disabled={off}
                  onClick={() => {
                    if (window.confirm(question)) void run("change");
                  }}
                >
                  New password
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </fieldset>
  );
}
