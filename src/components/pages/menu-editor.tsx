"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { useHydrated } from "@/components/accounts/hydrated";
import { Notice } from "@/components/notice";
import { TextLink } from "@/components/text-link";
import { checkMenu, menuLinkHelp, type MenuProblems, mostItems } from "@/lib/menu/schema";
import type { Reply } from "@/lib/pages/commands";
import type { PageState } from "@/lib/pages/state";
import { useAskBeforeLeaving } from "./ask-before-leaving";
import { LoggedOut } from "./logged-out";
import { send } from "./send";
import { SiteCheck } from "./site-check";

export type MenuItem =
  | { key: string; kind: "page"; title: string; state: PageState; label: string }
  | { key: string; kind: "link"; label: string; href: string };

type Props = { opened: string; items: MenuItem[]; login: string };

/** What is sent. The key of a page is its id. */
const toSend = (items: readonly MenuItem[], login: string, removed: readonly string[]) => ({
  items: items.map((item) =>
    item.kind === "page"
      ? { kind: item.kind, id: item.key, label: item.label }
      : { kind: item.kind, label: item.label, href: item.href },
  ),
  login,
  removed: [...removed],
});

/** Nothing is saved by itself, and every answer leaves the screen as it is. */
export function MenuEditor(props: Props) {
  const hydrated = useHydrated();
  const [items, setItems] = useState(props.items);
  const [login, setLogin] = useState(props.login);
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const [opened, setOpened] = useState(props.opened);
  const [saved, setSaved] = useState(() => JSON.stringify(toSend(props.items, props.login, [])));
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<{ round: number; reply: Reply } | null>(null);
  /** By the key of the link, so that a message moves with its link. */
  const [problems, setProblems] = useState<MenuProblems>({});
  const [said, setSaid] = useState("");

  const unsaved = JSON.stringify(toSend(items, login, removed)) !== saved;
  useAskBeforeLeaving(unsaved);

  const round = answer?.round;
  // Goes to what needs attention: the first wrong field, or else the message.
  useEffect(() => {
    if (round === undefined) return;
    const wrong = document.querySelector<HTMLElement>('#menu-editor [aria-invalid="true"]');
    if (wrong) wrong.focus();
    else document.getElementById("menu-result")?.scrollIntoView({ block: "nearest" });
  }, [round]);

  function show(reply: Reply) {
    const found: MenuProblems = {};
    if (reply.result === "problems") {
      for (const [name, message] of Object.entries(reply.problems)) {
        const [place = "", field] = name.split(".");
        found[field ? `${items[Number(place)]?.key}.${field}` : name] = message;
      }
    }
    setProblems(found);
    setAnswer((last) => ({ round: (last?.round ?? 0) + 1, reply }));
  }

  async function save() {
    const menu = toSend(items, login, removed);
    // The server checks with the same rules, and also looks at the addresses of the pages.
    const checked = checkMenu(menu);
    if ("problems" in checked) return show({ result: "problems", problems: checked.problems });
    setWorking(true);
    const reply = await send({ do: "menu", opened, menu });
    setWorking(false);
    if (reply.result === "done" && reply.menuOpened) {
      setOpened(reply.menuOpened);
      setRemoved([]);
      setSaved(JSON.stringify({ ...menu, removed: [] }));
    }
    show(reply);
  }

  function change(key: string, values: { label?: string; href?: string }) {
    setItems((before) => before.map((item) => (item.key === key ? { ...item, ...values } : item)));
  }

  function move(from: number, to: number) {
    const moved = items[from];
    if (!moved) return;
    const after = items.toSpliced(from, 1).toSpliced(to, 0, moved);
    setItems(after);
    setSaid(`${nameOf(moved)} is now link ${to + 1} of ${after.length}.`);
    // The button moves with its link, and would lose the focus.
    setTimeout(() => {
      const [first, second] = to < from ? ["up", "down"] : ["down", "up"];
      const button = document.getElementById(`${moved.key}-${first}`) as HTMLButtonElement | null;
      if (button && !button.disabled) button.focus();
      else document.getElementById(`${moved.key}-${second}`)?.focus();
    });
  }

  function remove(item: MenuItem) {
    setItems((before) => before.filter(({ key }) => key !== item.key));
    if (item.kind === "page") setRemoved((before) => [...before, item.key]);
    setSaid(`${nameOf(item)} is removed. Save the menu to finish.`);
    setTimeout(() => document.getElementById("links-heading")?.focus());
  }

  function addLink() {
    const key = crypto.randomUUID();
    setItems((before) => [...before, { key, kind: "link", label: "", href: "" }]);
    setSaid("A web link is added at the end.");
    setTimeout(() => document.getElementById(`${key}-label`)?.focus());
  }

  const busy = !hydrated || working;
  const reply = answer?.reply;
  return (
    // While it is being saved nothing can change, so the screen and the answer always agree.
    <fieldset id="menu-editor" disabled={busy} className="min-w-0 space-y-10">
      <div id="menu-result">
        {/* An older "done" must not look like the answer to what is running now. */}
        {reply && !(working && reply.result === "done") ? <Outcome key={round} reply={reply} /> : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>

      <section className="space-y-6">
        <h2 id="links-heading" tabIndex={-1} className="text-title font-bold">
          Links
        </h2>
        {items.length === 0 ? (
          <p className="text-muted">There are no links. Visitors see only the login.</p>
        ) : (
          <ol className="space-y-4">
            {items.map((item, index) => (
              <li
                key={item.key}
                aria-label={`Link ${index + 1}: ${nameOf(item)}`}
                className="space-y-4 border-2 border-control p-4"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <h3 className="min-w-40 flex-1 text-lead font-bold wrap-anywhere">
                    {index + 1}. {nameOf(item)}
                    <span className="font-normal"> ({item.kind === "page" ? "page" : "web link"})</span>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      id={`${item.key}-up`}
                      size="small"
                      variant="outline"
                      aria-label={`Up: move ${nameOf(item)}`}
                      disabled={busy || index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp aria-hidden="true" className="size-4" />
                      Up
                    </Button>
                    <Button
                      id={`${item.key}-down`}
                      size="small"
                      variant="outline"
                      aria-label={`Down: move ${nameOf(item)}`}
                      disabled={busy || index === items.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown aria-hidden="true" className="size-4" />
                      Down
                    </Button>
                    <Button
                      size="small"
                      variant="outline"
                      aria-label={`Remove ${nameOf(item)} from the menu`}
                      disabled={busy}
                      onClick={() => remove(item)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
                {item.kind === "page" && notSeen[item.state] ? <p>{notSeen[item.state]}</p> : null}
                <FormField
                  name={`${item.key}-label`}
                  label="Label"
                  hint={
                    item.kind === "page" ? `Leave it empty to use the title: “${item.title}”.` : undefined
                  }
                  value={item.label}
                  onChange={(event) => change(item.key, { label: event.target.value })}
                  autoComplete="off"
                  error={problems[`${item.key}.label`]}
                />
                {item.kind === "link" ? (
                  <FormField
                    name={`${item.key}-href`}
                    label="Address"
                    hint={menuLinkHelp}
                    value={item.href}
                    onChange={(event) => change(item.key, { href: event.target.value })}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    error={problems[`${item.key}.href`]}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        )}
        <Button variant="outline" disabled={busy || items.length >= mostItems} onClick={addLink}>
          Add a web link
        </Button>
        <p className="max-w-text">
          To add one of your pages, tick “Show in the menu” in its settings, in the{" "}
          <TextLink href="/admin/pages">list of pages</TextLink>. Removing its link here only unticks
          that box: the page itself stays.
        </p>
      </section>

      <section className="space-y-6">
        <h2 className="text-title font-bold">Login</h2>
        <FormField
          name="login"
          label="Label of the login link"
          hint="This link is always at the end of the menu. It cannot be removed."
          value={login}
          onChange={(event) => setLogin(event.target.value)}
          autoComplete="off"
          error={problems.login}
        />
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button working={working} disabled={busy} onClick={save}>
          Save the menu
        </Button>
        <p className="text-small font-bold">
          {unsaved ? "You have changes that are not saved." : "Everything is saved."}
        </p>
      </div>
    </fieldset>
  );
}

const nameOf = (item: MenuItem) =>
  item.label.trim() || (item.kind === "page" ? item.title : "New web link");

const notSeen: Record<PageState, string> = {
  live: "",
  changed: "",
  draft: "Visitors do not see this link until you publish the page.",
  hidden: "Visitors do not see this link while the page is hidden.",
};

function Outcome({ reply }: { reply: Reply }) {
  switch (reply.result) {
    case "done":
      return <SiteCheck reply={reply} />;
    case "signed-out":
      return <LoggedOut then="press “Save the menu” again" />;
    case "problems":
      return (
        <Notice tone="error" title="The menu was not saved.">
          <p>{reply.problems.menu ?? "Look at the messages below, then try again."}</p>
        </Notice>
      );
    default:
      return (
        <Notice
          tone="error"
          title={reply.result === "failed" ? reply.message : "It did not finish. Load the page again."}
        />
      );
  }
}
