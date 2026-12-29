"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { CheckField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { useAskBeforeLeaving } from "@/components/pages/ask-before-leaving";
import { LoggedOut } from "@/components/pages/logged-out";
import type { Reply } from "@/lib/research/commands";
import { type Readers, readersText, sameReaders } from "@/lib/research/readers";
import { send } from "./send";

export type PossibleReader = {
  id: string;
  name: string;
  /** Tells apart two people with the same name. */
  contact: string;
  /** Why this person could not read it now, if so. */
  note?: string;
};

type Props = { id: string; readers: Readers; people: readonly PossibleReader[] };

/** Who may read an exclusive item. It is saved apart from the text, and works at once. */
export function ReadersForm({ id, readers, people }: Props) {
  const hydrated = useHydrated();
  const [saved, setSaved] = useState(readers);
  const [chosen, setChosen] = useState(readers);
  const [working, setWorking] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const unsaved = !sameReaders(saved, chosen);
  useAskBeforeLeaving(unsaved);

  const shown = working && reply?.result === "done" ? null : reply;
  const problem =
    shown?.result === "failed"
      ? shown.message
      : shown?.result === "problems" || shown?.result === "saved-elsewhere"
        ? "It did not finish. Load this page again."
        : null;

  function tick(person: string, isTicked: boolean) {
    setChosen(({ everyone, investors }) => ({
      everyone,
      investors: isTicked ? [...investors, person] : investors.filter((other) => other !== person),
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = "Open this item to all investors, and to those you add later?";
    if (chosen.everyone && !saved.everyone && !window.confirm(question)) return;
    setWorking(true);
    const next: Readers = chosen.everyone ? { everyone: true, investors: [] } : chosen;
    const answer = await send("exclusive", { do: "readers", id, opened: saved, readers: next });
    if (answer.result === "done") {
      setSaved(next);
      setChosen(next);
    }
    setReply(answer);
    setWorking(false);
  }

  const option = (label: string, everyone: boolean) => (
    <label className="flex min-h-10 cursor-pointer items-center gap-3">
      <input
        type="radio"
        name="readers"
        className="size-6 shrink-0 accent-ink"
        checked={chosen.everyone === everyone}
        disabled={!hydrated || working}
        onChange={() => setChosen((before) => ({ ...before, everyone }))}
      />
      <span className="font-bold">{label}</span>
    </label>
  );

  return (
    <section aria-labelledby="readers-title" className="space-y-6 border-2 border-ink p-5">
      <h2 id="readers-title" className="text-title font-bold">
        Who can read this
      </h2>
      <p className="max-w-text">
        {readersText(saved)}. A change here works at once, also for an item that is already published.
        It does not save the text below. Copies that someone already downloaded cannot be called back.
      </p>
      <form onSubmit={submit} data-stays-here className="space-y-6">
        {shown?.result === "done" ? <Notice tone="done" title={shown.message} /> : null}
        {shown?.result === "signed-out" ? (
          <LoggedOut then="press “Save who can read this” again" />
        ) : null}
        {problem ? <Notice tone="error" title={problem} /> : null}
        <fieldset className="space-y-1">
          <legend className="sr-only">Who can read this</legend>
          {option("Only the investors I choose", false)}
          {option("All investors", true)}
        </fieldset>
        {chosen.everyone ? null : people.length === 0 ? (
          <p className="text-muted">There are no investors yet.</p>
        ) : (
          <fieldset className="space-y-1">
            <legend className="mb-2 font-bold">Investors</legend>
            {people.map(({ id: person, name, contact, note }) => (
              <CheckField
                key={person}
                id={`reader-${person}`}
                label={[name, contact, note].filter(Boolean).join(", ")}
                checked={chosen.investors.includes(person)}
                disabled={!hydrated || working}
                onChange={(event) => tick(person, event.target.checked)}
              />
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" working={working} disabled={!hydrated || !unsaved}>
            Save who can read this
          </Button>
          {unsaved ? <p className="text-small font-bold">This change is not saved.</p> : null}
        </div>
      </form>
    </section>
  );
}
