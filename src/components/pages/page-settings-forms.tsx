"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { CheckField, FormField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";
import type { CommandInput, Reply } from "@/lib/pages/commands";
import { LoggedOut } from "./logged-out";
import { send } from "./send";
import { SiteCheck } from "./site-check";

type Props = { id: string; title: string; slug: string; isDraft: boolean; inMenu: boolean };

function useCommand() {
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<{ round: number; reply: Reply } | null>(null);
  async function run(command: CommandInput): Promise<Reply> {
    setWorking(true);
    const reply = await send(command);
    setAnswer((last) => ({ round: (last?.round ?? 0) + 1, reply }));
    setWorking(false);
    return reply;
  }
  // An older "done" must not look like the answer to what is running now.
  const reply = working && answer?.reply.result === "done" ? undefined : answer?.reply;
  const problems: Record<string, string> = reply?.result === "problems" ? reply.problems : {};
  return { run, working, reply, problems, round: answer?.round };
}

function Problem({ reply, button }: { reply: Reply | undefined; button: string }) {
  if (reply?.result === "signed-out") return <LoggedOut then={`press “${button}” again`} />;
  if (reply?.result === "failed") return <Notice tone="error" title={reply.message} />;
  return null;
}

/** The address, menu and delete forms. Once the page is deleted, only the result is left. */
export function PageSettingsForms(page: Props) {
  const [deleted, setDeleted] = useState<Extract<Reply, { result: "done" }> | null>(null);
  if (deleted) {
    return (
      <div className="space-y-8">
        <SiteCheck reply={deleted} />
        <TextLink href="/admin/pages">Back to all pages</TextLink>
      </div>
    );
  }
  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h2 className="text-title font-bold">Address</h2>
        <AddressForm {...page} />
      </section>
      <section id="menu" className="space-y-6">
        <h2 className="text-title font-bold">Menu</h2>
        <MenuForm {...page} />
      </section>
      <section className="space-y-6">
        <h2 className="text-title font-bold">Delete</h2>
        <p className="max-w-text">
          This removes the page and every saved version of it. It cannot be undone. To take it off the
          site for a while, hide it instead.
        </p>
        <DeleteForm {...page} onDeleted={setDeleted} />
      </section>
    </div>
  );
}

function AddressForm({ id, slug, isDraft }: Props) {
  const hydrated = useHydrated();
  const { run, working, reply, problems, round } = useCommand();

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
      <Problem reply={reply} button="Change address" />
      {reply?.result === "done" ? (
        <SiteCheck key={round} reply={reply} />
      ) : null}
      {isDraft ? null : (
        <Notice title="Old links to this page will stop working">
          <p>
            Links on other sites, bookmarks, search results and links in your own pages still use the
            old address. They will show “Page not found” as soon as you change it.
          </p>
        </Notice>
      )}
      <FormField
        name="address"
        label="Address"
        hint="The part after the first slash. For the page /about-us, type about-us."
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

/** Works at once. The box changes only when the server says that it is done. */
function MenuForm(page: Props) {
  const hydrated = useHydrated();
  const { run, working, reply, round } = useCommand();
  const [inMenu, setInMenu] = useState(page.inMenu);

  async function change(ticked: boolean) {
    const answer = await run({ do: "in-menu", id: page.id, inMenu: ticked });
    if (answer.result === "done") setInMenu(ticked);
  }

  return (
    <div className="space-y-6">
      <Problem reply={reply} button="Show in the menu" />
      {reply?.result === "done" ? <SiteCheck key={round} reply={reply} /> : null}
      <CheckField
        id="in-menu"
        label="Show in the menu"
        checked={inMenu}
        disabled={!hydrated || working}
        onChange={(event) => void change(event.target.checked)}
      />
      <p className="max-w-text">
        This changes at once. Visitors see the link only while they can see the page. Its place and its
        label are on the <TextLink href="/admin/menu">menu screen</TextLink>.
      </p>
    </div>
  );
}

function DeleteForm({
  id,
  title,
  onDeleted,
}: Props & { onDeleted: (reply: Extract<Reply, { result: "done" }>) => void }) {
  const hydrated = useHydrated();
  const { run, working, reply, problems } = useCommand();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("title") ?? "");
    const answer = await run({ do: "delete", id, title: typed });
    if (answer.result === "done") onDeleted(answer);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Problem reply={reply} button="Delete for good" />
      <FormField
        name="title"
        id="delete-title"
        label="Type the title of the page to delete it"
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
