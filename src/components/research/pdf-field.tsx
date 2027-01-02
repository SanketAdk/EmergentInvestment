"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { useHydrated } from "@/components/accounts/hydrated";
import { Notice } from "@/components/notice";
import { LoggedOut } from "@/components/pages/logged-out";
import { privateFile } from "@/lib/images/private-file";
import type { Area } from "@/lib/research/area";
import { limitText, megabytes, type PdfFile } from "@/lib/research/pdf-rules";
import { problemWith, uploadPdf } from "./upload-pdf";

type Props = {
  area: Area;
  item: string;
  value: PdfFile | null;
  error?: string;
  onChange: (file: PdfFile) => void;
  /** While true, publishing would use the old file. */
  onBusy: (busy: boolean) => void;
};

type Trouble = "interrupted" | "signed-out" | null;

/** The one PDF of an item. A failed upload keeps the chosen file, for another try. */
export function PdfField({ area, item, value, error, onChange, onBusy }: Props) {
  const hydrated = useHydrated();
  const [file, setFile] = useState<File | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [wrong, setWrong] = useState<string | undefined>();
  const [replacing, setReplacing] = useState(false);
  const [note, setNote] = useState<string | undefined>();
  const sent = useRef<string | undefined>(undefined);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  const working = part !== null;
  const isChoosing = !value || replacing;

  async function upload() {
    if (!file) return setWrong("Choose a PDF first.");
    setTrouble(null);
    setWrong(undefined);
    setNote(undefined);
    const problem = await problemWith(area, file);
    if (problem) return setWrong(problem);

    const control = new AbortController();
    running.current = control;
    setPart(0);
    onBusy(true);
    const answer = await uploadPdf({
      area,
      item,
      file,
      sent: sent.current,
      signal: control.signal,
      onProgress: setPart,
    });
    running.current = null;
    setPart(null);
    onBusy(false);
    sent.current = "sent" in answer ? answer.sent : undefined;
    switch (answer.result) {
      case "added":
        setFile(null);
        setReplacing(false);
        setNote(answer.note);
        return onChange(answer.file);
      case "refused":
        return setWrong(answer.message);
      case "cancelled":
        return;
      default:
        setTrouble(answer.result);
    }
  }

  return (
    <fieldset className="max-w-text border-2 border-control p-4">
      <legend className="px-2 font-bold">PDF</legend>
      <div className="space-y-4">
        {value ? (
          <p className="wrap-break-word">
            <span className="font-bold">{value.name}</span> ({megabytes(value.bytes)}).{" "}
            <a
              href={privateFile(value.id)}
              // The link downloads the file. The new tab keeps this page if it fails.
              target="_blank"
              rel="noopener"
              className="underline decoration-2 underline-offset-4 hover:decoration-4"
            >
              Download it to check
            </a>
          </p>
        ) : null}
        {note ? <Notice title={note} /> : null}
        {isChoosing ? (
          <>
            <FormField
              id="pdf-file"
              name="pdf-file"
              type="file"
              accept="application/pdf,.pdf"
              label={value ? "New PDF file" : "PDF file"}
              hint={`Up to ${limitText(area)}. Readers get it under the title of this item, not under this file’s name.`}
              disabled={!hydrated || working}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setWrong(undefined);
                setTrouble(null);
                sent.current = undefined;
              }}
              error={wrong ?? (value ? undefined : error)}
            />
            {working ? (
              <div className="space-y-2">
                <label htmlFor="pdf-progress" className="block font-bold">
                  {part < 1 ? `Uploading: ${Math.floor(part * 100)}%` : "Checking the file…"}
                </label>
                <progress id="pdf-progress" value={part} max={1} className="h-3 w-full accent-ink" />
                <p className="text-small text-muted">
                  Keep this page open. You can go on writing and save the draft.
                </p>
              </div>
            ) : null}
            {trouble === "interrupted" ? (
              <Notice tone="error" title="The upload was interrupted. The PDF was not added.">
                <p>
                  Nothing you typed is lost, and your file is still chosen. Check your connection,
                  then press “Try again”.
                </p>
              </Notice>
            ) : null}
            {trouble === "signed-out" ? <LoggedOut then="press “Try again”" /> : null}
            <div className="flex flex-wrap gap-2">
              {working ? (
                <Button size="small" variant="outline" onClick={() => running.current?.abort()}>
                  Cancel upload
                </Button>
              ) : (
                <>
                  <Button size="small" disabled={!hydrated} onClick={upload}>
                    {trouble ? "Try again" : "Upload PDF"}
                  </Button>
                  {value ? (
                    <Button size="small" variant="outline" onClick={() => setReplacing(false)}>
                      Keep the PDF above
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          </>
        ) : (
          <Button size="small" variant="outline" disabled={!hydrated} onClick={() => setReplacing(true)}>
            Replace the PDF
          </Button>
        )}
      </div>
    </fieldset>
  );
}
