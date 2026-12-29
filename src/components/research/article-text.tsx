"use client";

import { type ChangeEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { RichTextField } from "@/components/pages/rich-text-field";
import { emptyRichText, isEmptyRichText, type RichTextDoc } from "@/lib/rich-text/schema";
import type { Imported } from "@/lib/rich-text/import";
import { importFile, importTypes } from "./import-file";

type Props = {
  id: string;
  label: string;
  lang?: "ne";
  value: RichTextDoc | null;
  error?: string;
  onChange: (text: RichTextDoc) => void;
};

/** One text of an article, written here or taken from a file. */
export function ArticleText({ id, label, lang, value, error, onChange }: Props) {
  const hydrated = useHydrated();
  // The editor reads its text once, so an imported text gets a new editor.
  const [start, setStart] = useState({ round: 0, text: value ?? emptyRichText() });
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState("");
  const [imported, setImported] = useState<Imported | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setWorking(true);
    setWrong("");
    setImported(null);
    const answer = await importFile(file);
    setWorking(false);
    // So that the same file can be chosen again.
    input.value = "";
    if ("error" in answer) return setWrong(answer.error);
    const question = `Replace everything in “${label}” with the text of this file?`;
    if (value && !isEmptyRichText(value) && !window.confirm(question)) return;
    setStart(({ round }) => ({ round: round + 1, text: answer.doc }));
    setImported(answer);
    onChange(answer.doc);
  }

  return (
    <div className="space-y-4">
      <FormField
        id={`${id}-file`}
        name={`${id}-file`}
        type="file"
        accept={importTypes}
        label={`Import “${label}” from a file`}
        hint="Markdown (.md) or HTML (.html). Images are never taken from a file. You may also just write below."
        disabled={!hydrated || working}
        onChange={choose}
        error={wrong || undefined}
      />
      {imported ? (
        <Notice tone="done" title="The text is imported, but not saved yet. Read it through.">
          {imported.heading ? (
            <p>
              The main heading “{imported.heading}” was left out, because the page already shows the
              title.
            </p>
          ) : null}
          {imported.dropped.length > 0 ? (
            <>
              <p>Left out or changed:</p>
              <ul className="list-disc pl-6">
                {imported.dropped.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>Nothing else was left out.</p>
          )}
        </Notice>
      ) : null}
      <RichTextField
        key={start.round}
        id={id}
        label={label}
        lang={lang}
        initial={start.text}
        // The server checks it. Until then it is only kept, never shown.
        onChange={(text) => onChange(text as RichTextDoc)}
        error={error}
      />
    </div>
  );
}
