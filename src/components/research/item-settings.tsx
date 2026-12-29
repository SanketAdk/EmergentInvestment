"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { CheckField, FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { LoggedOut } from "@/components/pages/logged-out";
import { TextLink } from "@/components/text-link";
import type { CommandInput, Reply } from "@/lib/research/commands";
import { type ItemKind, itemPath } from "@/lib/research/kinds";
import { send } from "./send";

type Props = { id: string; kind: ItemKind; title: string; slug: string; isDraft: boolean };

function useCommand() {
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<Reply>();
  async function run(command: CommandInput): Promise<Reply> {
    setWorking(true);
    const reply = await send(command);
    setAnswer(reply);
    setWorking(false);
    return reply;
  }
  // An older "done" must not look like the answer to what is running now.
  const reply = working && answer?.result === "done" ? undefined : answer;
  const problems = reply?.result === "problems" ? reply.problems : {};
  return { run, working, reply, problems };
}

function Outcome({ reply, button }: { reply: Reply | undefined; button: string }) {
  if (reply?.result === "signed-out") return <LoggedOut then={`press “${button}” again`} />;
  if (reply?.result === "failed") return <Notice tone="error" title={reply.message} />;
  if (reply?.result === "done") return <Notice tone="done" title={reply.message} />;
  return null;
}

/** The address and delete forms. Once the item is deleted, only the result is left. */
export function ItemSettings(item: Props) {
  const [deleted, setDeleted] = useState("");
  if (deleted) {
    return (
      <div className="space-y-8">
        <Notice tone="done" title={deleted} />
        <TextLink href="/admin/research">Back to public research</TextLink>
      </div>
    );
  }
  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h2 className="text-title font-bold">Address</h2>
        <AddressForm {...item} />
      </section>
      <section className="space-y-6">
        <h2 className="text-title font-bold">Delete</h2>
        <p className="max-w-text">
          This removes the item, every saved version of it and all its PDFs. It cannot be undone. To
          take it off the site for a while, use “Take off the site” in the editor.
        </p>
        <DeleteForm {...item} onDeleted={setDeleted} />
      </section>
    </div>
  );
}

function AddressForm({ id, kind, slug, isDraft }: Props) {
  const hydrated = useHydrated();
  const { run, working, reply, problems } = useCommand();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run({
      do: "move",
      id,
      address: String(form.get("address") ?? ""),
      confirmed: form.get("confirmed") === "on",
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Outcome reply={reply} button="Change address" />
      {isDraft ? null : (
        <Notice title="Old links to this item will stop working">
          <p>
            Links on other sites, bookmarks and search results still use the old address. They will
            show “Page not found” as soon as you change it. Links to the PDF itself go on working.
          </p>
        </Notice>
      )}
      <FormField
        name="address"
        label="Address"
        hint={`The last part, after ${itemPath(kind, "")}.`}
        defaultValue={slug}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        error={problems.address}
        required
      />
      {isDraft ? null : (
        <CheckField
          id="confirmed"
          name="confirmed"
          label="I understand that old links and search results will stop working"
          error={problems.confirmed}
        />
      )}
      <Button type="submit" variant="outline" working={working} disabled={!hydrated}>
        Change address
      </Button>
    </form>
  );
}

function DeleteForm({ id, title, onDeleted }: Props & { onDeleted: (message: string) => void }) {
  const hydrated = useHydrated();
  const { run, working, reply, problems } = useCommand();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("title") ?? "");
    const answer = await run({ do: "delete", id, title: typed });
    if (answer.result === "done") onDeleted(answer.message);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Outcome reply={reply} button="Delete for good" />
      <FormField
        name="title"
        id="delete-title"
        label="Type the title of the item to delete it"
        hint={title}
        autoComplete="off"
        error={problems.title}
        required
      />
      <Button type="submit" variant="outline" working={working} disabled={!hydrated}>
        Delete for good
      </Button>
    </form>
  );
}
