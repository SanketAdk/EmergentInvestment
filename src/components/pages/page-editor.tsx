"use client";

import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import { useHydrated } from "@/components/investors/hydrated";
import { Notice } from "@/components/notice";
import type { Reply, Version } from "@/lib/pages/commands";
import { mostSections, type Problems } from "@/lib/pages/draft";
import { type PageState, stateLabels } from "@/lib/pages/state";
import { type EditorValues, type SectionValues, toPage, toValues } from "@/sections/editor-values";
import { typesToAdd } from "@/sections/forms";
import { definitions, emptySection, type SectionType } from "@/sections/registry";
import { LoggedOut } from "./logged-out";
import { SectionCard } from "./section-card";
import { send } from "./send";
import { SiteCheck } from "./site-check";
import { UnsavedChanges } from "./unsaved-changes";

type Props = {
  id: string;
  path: string;
  isHome: boolean;
  state: PageState;
  inMenu: boolean;
  version: Version;
  values: EditorValues;
};

type Task = "save" | "preview" | "publish" | "unpublish";
type Result = { round: number; task: Task; reply: Reply };

const sections = "sections" as const;
const noProblems: Problems = {};

/**
 * Nothing here is saved by itself. Every answer, a refusal too, leaves the text
 * on the screen as it is.
 */
export function PageEditor(props: Props) {
  const { id, path, isHome } = props;
  const editor = `/admin/pages/${id}`;
  const hydrated = useHydrated();
  const form = useForm<EditorValues>({ defaultValues: props.values });
  const list = useFieldArray({ control: form.control, name: sections, keyName: "key" });

  const [state, setState] = useState(props.state);
  const [version, setVersion] = useState(props.version);
  const [saved, setSaved] = useState(() => JSON.stringify(toPage(props.values)));
  const [working, setWorking] = useState<Task | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  /** Where to go once UnsavedChanges has stopped asking. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [said, setSaid] = useState("");

  const reply = result?.reply;
  const round = result?.round;
  const problems = reply?.result === "problems" ? reply.problems : noProblems;

  // Goes to what needs attention: the first wrong field, or else the message.
  useEffect(() => {
    if (round === undefined) return;
    const editor = document.getElementById("page-editor");
    const wrong = editor?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (wrong) wrong.focus();
    else document.getElementById("page-result")?.scrollIntoView({ block: "nearest" });
  }, [round]);

  // A full page load each time: the browser's Back button then loads the editor
  // again, with the newest version, and not an older copy that it kept.
  useEffect(() => {
    if (leaving !== null) window.location.assign(leaving);
  }, [leaving]);

  function show(task: Task, answer: Reply) {
    setResult((last) => ({ round: (last?.round ?? 0) + 1, task, reply: answer }));
    setWorking(null);
    if (answer.result !== "problems") return;
    const wrong = Object.keys(answer.problems).map((key) => key.split(".")[0] ?? "");
    setOpen((before) => new Set([...before, ...wrong]));
  }

  /** `opened` is the version this text is based on, or the one it should replace. */
  async function store(task: "save" | "preview" | "publish", opened = version.id) {
    const values = form.getValues();
    const damaged = values.sections.filter(({ problem }) => problem !== "");
    if (damaged.length > 0) {
      const message = "Remove this section first. Then you can save the page.";
      const found = Object.fromEntries(damaged.map((section) => [section.id, message]));
      return show(task, { result: "problems", problems: found });
    }
    setWorking(task);
    const page = toPage(values);
    const sent = JSON.stringify(page);
    const answer = await send({ do: task === "publish" ? "publish" : "save", id, opened, page });
    if ((answer.result === "done" || answer.result === "failed") && answer.version) {
      setVersion(answer.version);
      setSaved(sent);
    }
    if (answer.result === "done" && answer.state) setState(answer.state);
    if (task === "preview" && answer.result === "done") return setLeaving(`${editor}/preview`);
    show(task, answer);
  }

  async function unpublish() {
    const question = "Take this page off the site? Visitors will get “Page not found”.";
    if (!window.confirm(question)) return;
    setWorking("unpublish");
    const answer = await send({ do: "unpublish", id });
    if (answer.result === "done" && answer.state) setState(answer.state);
    show("unpublish", answer);
  }

  function insert(at: number, section: SectionValues) {
    list.insert(at, section, { shouldFocus: false });
    setOpen((before) => new Set([...before, section.id]));
    setSaid(`Section ${at + 1} is added.`);
    // Once it is on the page.
    setTimeout(() => document.getElementById(`${section.id}-heading`)?.focus());
  }

  function add(type: SectionType) {
    insert(list.fields.length, toValues(emptySection(type, crypto.randomUUID())));
  }

  function duplicate(index: number) {
    const copy = structuredClone(form.getValues(`${sections}.${index}`));
    insert(index + 1, { ...copy, id: crypto.randomUUID() });
  }

  function remove(index: number) {
    if (!window.confirm(`Remove section ${index + 1} from this page?`)) return;
    list.remove(index);
    setSaid(`Section ${index + 1} is removed.`);
    setTimeout(() => document.getElementById("sections-heading")?.focus());
  }

  function move(from: number, to: number) {
    const moved = list.fields[from];
    if (!moved || from === to) return;
    list.move(from, to);
    setSaid(`Section ${from + 1} is now section ${to + 1}.`);
    // The button moves with its section, and would lose the focus.
    setTimeout(() => {
      const [first, second] = to < from ? ["up", "down"] : ["down", "up"];
      const button = document.getElementById(`${moved.id}-${first}`) as HTMLButtonElement | null;
      if (button && !button.disabled) button.focus();
      else document.getElementById(`${moved.id}-${second}`)?.focus();
    });
  }

  const busy = !hydrated || working !== null;
  const full = list.fields.length >= mostSections;

  return (
    <div id="page-editor" className="space-y-10">
      <div className="sticky top-0 z-10 space-y-3 border-b-2 border-ink bg-surface py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            working={working === "save"}
            disabled={busy}
            onClick={() => store("save")}
          >
            Save draft
          </Button>
          <Button
            variant="outline"
            working={working === "preview"}
            disabled={busy}
            onClick={() => store("preview")}
          >
            Preview
          </Button>
          <Button working={working === "publish"} disabled={busy} onClick={() => store("publish")}>
            Publish
          </Button>
          {isHome || state === "draft" ? null : (
            <Button
              variant="outline"
              working={working === "unpublish"}
              disabled={busy}
              onClick={unpublish}
            >
              Take off the site
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-small">
          <p>{stateLabels[state]}</p>
          <p>
            <span>
              {isHome ? "Not in the menu: the logo links here" : menuText(props.inMenu, state)}
            </span>
            {isHome ? null : (
              <>
                {" "}
                {/* Not a new tab: this asks first if something is not saved. */}
                <a
                  href={`${editor}/settings#menu`}
                  aria-label="Change whether this page is in the menu"
                  className="inline-block py-1 underline decoration-2 underline-offset-4"
                >
                  Change
                </a>
              </>
            )}
          </p>
          <p className="text-muted">Last saved: {version.savedAt}</p>
          <UnsavedChanges control={form.control} saved={saved} leaving={leaving !== null} />
          {/* A full page load, for the same reason as above. */}
          <a href={`${editor}/history`} className="inline-block py-1 underline decoration-2 underline-offset-4">
            History
          </a>
          {state === "live" || state === "changed" ? (
            <a
              href={path}
              target="_blank"
              rel="noopener"
              className="inline-block py-1 underline decoration-2 underline-offset-4"
            >
              See the page on the site (new tab)
            </a>
          ) : null}
        </div>
      </div>

      <div id="page-result">
        {/* An older "done" must not look like the answer to what is running now. */}
        {result && !(working && result.reply.result === "done") ? (
          <Outcome
            key={result.round}
            result={result}
            busy={busy}
            onKeepMine={(theirs) => store("save", theirs)}
            onOpenTheirs={() => setLeaving(editor)}
          />
        ) : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>

      <section className="space-y-6">
        <h2 className="text-title font-bold">About this page</h2>
        <FormField {...form.register("title")} label="Title" error={problems.title} />
        <FormField
          {...form.register("searchTitle")}
          label="Title in search results"
          hint="Also shown in the browser tab. If it is empty, the title above is used."
          error={problems.searchTitle}
        />
        <TextAreaField
          {...form.register("searchDescription")}
          id="searchDescription"
          label="Description in search results"
          hint="One or two sentences. You may leave it empty."
          rows={3}
          error={problems.searchDescription}
        />
      </section>

      <section className="space-y-6">
        <h2 id="sections-heading" tabIndex={-1} className="text-title font-bold">
          Sections
        </h2>
        {list.fields.length === 0 ? (
          <p className="text-muted">This page is empty. Add its first section below.</p>
        ) : (
          <ol className="space-y-4">
            {list.fields.map((section, index) => (
              <SectionCard
                key={section.key}
                index={index}
                count={list.fields.length}
                section={section}
                form={form}
                problems={problems}
                isOpen={open.has(section.id)}
                isTarget={target === index && dragged !== index}
                onToggle={() =>
                  setOpen((before) => {
                    const after = new Set(before);
                    if (!after.delete(section.id)) after.add(section.id);
                    return after;
                  })
                }
                onMove={(to) => move(index, to)}
                onDuplicate={() => duplicate(index)}
                onRemove={() => remove(index)}
                onDragStart={() => setDragged(index)}
                onDragOver={() => {
                  if (dragged === null) return false;
                  if (target !== index) setTarget(index);
                  return true;
                }}
                onDrop={() => {
                  if (dragged === null) return false;
                  move(dragged, index);
                  return true;
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setTarget(null);
                }}
              />
            ))}
          </ol>
        )}
        <div className="space-y-3">
          <h3 className="font-bold">Add a section</h3>
          <div className="flex flex-wrap gap-3">
            {typesToAdd.map((type) => (
              <Button
                key={type}
                variant="outline"
                size="small"
                disabled={!hydrated || full}
                onClick={() => add(type)}
              >
                Add “{definitions[type].name}”
              </Button>
            ))}
          </div>
          {full ? <p>This page has the most sections it can have.</p> : null}
        </div>
      </section>
    </div>
  );
}

function menuText(inMenu: boolean, state: PageState): string {
  if (!inMenu) return "Not in the menu";
  if (state === "draft") return "In the menu once it is published";
  return state === "hidden" ? "In the menu once it is shown again" : "In the menu";
}

type OutcomeProps = {
  result: Result;
  busy: boolean;
  onKeepMine: (theirs: string) => void;
  onOpenTheirs: () => void;
};

const buttonNames: Record<Task, string> = {
  save: "Save draft",
  preview: "Preview",
  publish: "Publish",
  unpublish: "Take off the site",
};

function Outcome({ result: { task, reply }, busy, onKeepMine, onOpenTheirs }: OutcomeProps) {
  switch (reply.result) {
    case "done":
      return <SiteCheck reply={reply} />;
    case "signed-out":
      return <LoggedOut then={`press “${buttonNames[task]}” again`} />;
    case "failed":
      return (
        <Notice tone="error" title={reply.message}>
          <p>Your text is still on this screen.</p>
        </Notice>
      );
    case "problems":
      return (
        <Notice
          tone="error"
          title={task === "publish" ? "This page cannot be published yet." : "This was not saved."}
        >
          <p>{reply.problems.page ?? "Look at the messages below, then try again."}</p>
        </Notice>
      );
    case "saved-elsewhere":
      return (
        <div className="space-y-4">
          <Notice tone="error" title={`This page was saved somewhere else on ${reply.version.savedAt}.`}>
            <p>
              Your text is still here, but it is not saved. If you keep yours, it becomes the newest
              draft, and the other version stays in the history of this page. If you open the other
              version, what you changed in this tab is lost.
            </p>
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => onKeepMine(reply.version.id)}>
              Keep mine
            </Button>
            <Button variant="outline" disabled={busy} onClick={onOpenTheirs}>
              Open the other version
            </Button>
          </div>
        </div>
      );
  }
}
