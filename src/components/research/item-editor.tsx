"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import { useHydrated } from "@/components/accounts/hydrated";
import { Notice } from "@/components/notice";
import { useAskBeforeLeaving } from "@/components/pages/ask-before-leaving";
import { ImageField } from "@/components/pages/image-field";
import { LoggedOut } from "@/components/pages/logged-out";
import { type Area, areas, stateLabel } from "@/lib/research/area";
import type { Reply, Version } from "@/lib/research/commands";
import { type ItemDraft, type Problems, splitTags } from "@/lib/research/draft";
import type { ItemKind } from "@/lib/research/kinds";
import type { PdfFile } from "@/lib/research/pdf-rules";
import type { ItemState } from "@/lib/research/state";
import { ArticleText } from "./article-text";
import { PdfField } from "./pdf-field";
import { PdfPassword } from "./pdf-password";
import { send } from "./send";

type Props = {
  area: Area;
  id: string;
  kind: ItemKind;
  path: string;
  state: ItemState;
  version: Version;
  item: ItemDraft;
  pdf: PdfFile | null;
  /** Exclusive items only. */
  hasPdfPassword: boolean;
  /** A saved text could not be read, and is missing here. */
  isDamaged: boolean;
  categories: readonly string[];
};

/** The tags stay as typed until they are sent. */
type Values = Omit<ItemDraft, "tags"> & { tags: string };
type Task = "save" | "preview" | "publish" | "unpublish";
type Result = { round: number; task: Task; reply: Reply };

const toItem = (values: Values): ItemDraft => ({ ...values, tags: splitTags(values.tags) });
const noProblems: Problems = {};
const link = "inline-block py-1 underline decoration-2 underline-offset-4";

/**
 * Nothing here is saved by itself. Every answer, a refusal too, leaves the text
 * on the screen as it is.
 */
export function ItemEditor(props: Props) {
  const { area, id, kind, path } = props;
  const { home, takeOff, takeOffQuestion } = areas[area];
  const editor = `${home}/${id}`;
  const hydrated = useHydrated();
  const [values, setValues] = useState<Values>(() => ({
    ...props.item,
    tags: props.item.tags.join(", "),
  }));
  const [pdf, setPdf] = useState(props.pdf);
  const [locked, setLocked] = useState(props.hasPdfPassword);
  const [state, setState] = useState(props.state);
  const [version, setVersion] = useState(props.version);
  const [saved, setSaved] = useState(() => JSON.stringify(props.item));
  const [working, setWorking] = useState<Task | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  /** Where to go once nothing asks any more. */
  const [leaving, setLeaving] = useState<string | null>(null);

  const reply = result?.reply;
  const round = result?.round;
  const problems = reply?.result === "problems" ? reply.problems : noProblems;
  const unsaved = JSON.stringify(toItem(values)) !== saved;
  useAskBeforeLeaving((unsaved || uploading) && leaving === null);

  // Goes to what needs attention: the first wrong field, or else the message.
  useEffect(() => {
    if (round === undefined) return;
    const form = document.getElementById("page-editor");
    const wrong = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (wrong) wrong.focus();
    else document.getElementById("page-result")?.scrollIntoView({ block: "nearest" });
  }, [round]);

  // A full page load each time: the browser's Back button then loads the editor
  // again, with the newest version, and not an older copy that it kept.
  useEffect(() => {
    if (leaving !== null) window.location.assign(leaving);
  }, [leaving]);

  const set = (change: Partial<Values>) => setValues((before) => ({ ...before, ...change }));

  function show(task: Task, answer: Reply) {
    setResult((last) => ({ round: (last?.round ?? 0) + 1, task, reply: answer }));
    setWorking(null);
  }

  /** `opened` is the version this text is based on, or the one it should replace. */
  async function store(task: "save" | "preview" | "publish", opened = version.id) {
    setWorking(task);
    const item = toItem(values);
    const answer = await send(area, { do: task === "publish" ? "publish" : "save", id, opened, item });
    if ((answer.result === "done" || answer.result === "failed") && answer.version) {
      setVersion(answer.version);
      setSaved(JSON.stringify(item));
    }
    if (answer.result === "done" && answer.state) setState(answer.state);
    if (task === "preview" && answer.result === "done") return setLeaving(`${editor}/preview`);
    show(task, answer);
  }

  async function unpublish() {
    if (!window.confirm(takeOffQuestion)) return;
    setWorking("unpublish");
    const answer = await send(area, { do: "unpublish", id });
    if (answer.result === "done" && answer.state) setState(answer.state);
    show("unpublish", answer);
  }

  const busy = !hydrated || working !== null;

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
          {/* Leaving would end the upload, and publishing would use the old PDF. */}
          <Button
            variant="outline"
            working={working === "preview"}
            disabled={busy || uploading}
            onClick={() => store("preview")}
          >
            Preview
          </Button>
          <Button
            working={working === "publish"}
            disabled={busy || uploading}
            onClick={() => store("publish")}
          >
            Publish
          </Button>
          {state === "draft" ? null : (
            <Button
              variant="outline"
              working={working === "unpublish"}
              disabled={busy || uploading}
              onClick={unpublish}
            >
              {takeOff}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-small">
          <p>{stateLabel(area, state)}</p>
          <p className="text-muted">Last saved: {version.savedAt}</p>
          <p className="font-bold">
            {uploading
              ? "A PDF is being uploaded."
              : unsaved
                ? "You have changes that are not saved."
                : "Everything is saved."}
          </p>
          {/* Full page loads, for the same reason as above. */}
          <a href={`${editor}/history`} className={link}>
            History
          </a>
          <a href={`${editor}/settings`} className={link}>
            Address, move or delete
          </a>
          {/* The owner cannot open the portal. The preview shows an exclusive item. */}
          {area === "public" && (state === "live" || state === "changed") ? (
            <a href={path} target="_blank" rel="noopener" className={link}>
              See it on the site (new tab)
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
            takeOff={takeOff}
            busy={busy}
            onKeepMine={(theirs) => store("save", theirs)}
            onOpenTheirs={() => setLeaving(editor)}
          />
        ) : null}
      </div>

      {props.isDamaged ? (
        <Notice tone="error" title="A text of this item is damaged and is missing below.">
          <p>
            Older versions are in the history. If you save now, the damaged version stays there too.
          </p>
        </Notice>
      ) : null}

      <section className="space-y-6">
        <h2 className="text-title font-bold">About this item</h2>
        <FormField
          name="title"
          label="Title"
          value={values.title}
          onChange={(event) => set({ title: event.target.value })}
          error={problems.title}
        />
        <TextAreaField
          id="summary"
          label="Summary"
          hint="One paragraph. It is shown in the list."
          rows={5}
          value={values.summary}
          onChange={(event) => set({ summary: event.target.value })}
          error={problems.summary}
        />
        <FormField
          name="date"
          type="date"
          label="Date"
          hint="Shown to readers. With a later date, it stays hidden until that day begins in Kathmandu."
          value={values.date}
          onChange={(event) => set({ date: event.target.value })}
          error={problems.date}
        />
        <FormField
          name="category"
          label="Category"
          hint="You may leave it empty. Categories you used before are suggested."
          list="categories"
          autoComplete="off"
          value={values.category}
          onChange={(event) => set({ category: event.target.value })}
          error={problems.category}
        />
        <datalist id="categories">
          {props.categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
        <FormField
          name="tags"
          label="Tags"
          hint="With commas between them, such as: energy, banks. You may leave it empty."
          autoComplete="off"
          value={values.tags}
          onChange={(event) => set({ tags: event.target.value })}
          error={problems.tags}
        />
      </section>

      {kind === "article" ? (
        <section className="space-y-6">
          <h2 className="text-title font-bold">Text</h2>
          <ArticleText
            id="body"
            label="Text of the article"
            value={values.body}
            error={problems.body}
            onChange={(body) => set({ body })}
          />
        </section>
      ) : null}

      <section className="space-y-6">
        <h2 className="text-title font-bold">
          {kind === "article" ? "PDF version" : "File"}
        </h2>
        {kind === "article" ? (
          <div className="space-y-2">
            <p className="max-w-text">
              You may leave it out. Whoever can read the article can download it.
            </p>
            {pdf ? (
              <Button
                size="small"
                variant="outline"
                disabled={uploading}
                onClick={() => {
                  setPdf(null);
                  set({ fileId: null });
                }}
              >
                Remove the PDF
              </Button>
            ) : null}
          </div>
        ) : null}
        <PdfField
          area={area}
          item={id}
          value={pdf}
          error={problems.file ?? problems.fileId}
          onBusy={setUploading}
          onChange={(file) => {
            setPdf(file);
            set({ fileId: file.id });
            // The server makes the first one together with the upload.
            if (area === "exclusive") setLocked(true);
          }}
        />
        {area === "exclusive" && pdf ? (
          <PdfPassword item={id} file={pdf.id} exists={locked} onMade={() => setLocked(true)} />
        ) : null}
      </section>

      <section className="space-y-6">
        <h2 className="text-title font-bold">Cover image</h2>
        <p className="max-w-text">You may leave it out. It is shown on the page of this item.</p>
        <ImageField
          id="cover"
          value={values.cover}
          onChange={(cover) => set({ cover })}
          error={problems.cover}
        />
      </section>

      <section className="space-y-6">
        <h2 className="text-title font-bold">In Nepali</h2>
        <p className="max-w-text">
          You may leave this empty. Write or check it yourself: nothing is translated by itself.
        </p>
        <FormField
          name="titleNe"
          label="Title in Nepali"
          lang="ne"
          value={values.titleNe}
          onChange={(event) => set({ titleNe: event.target.value })}
          error={problems.titleNe}
        />
        <TextAreaField
          id="summaryNe"
          label="Summary in Nepali"
          lang="ne"
          rows={5}
          value={values.summaryNe}
          onChange={(event) => set({ summaryNe: event.target.value })}
          error={problems.summaryNe}
        />
        {kind === "article" ? (
          <ArticleText
            id="bodyNe"
            label="Text in Nepali"
            lang="ne"
            value={values.bodyNe}
            error={problems.bodyNe}
            onChange={(bodyNe) => set({ bodyNe })}
          />
        ) : null}
      </section>
    </div>
  );
}

const buttonNames: Record<Exclude<Task, "unpublish">, string> = {
  save: "Save draft",
  preview: "Preview",
  publish: "Publish",
};

type OutcomeProps = {
  result: Result;
  takeOff: string;
  busy: boolean;
  onKeepMine: (theirs: string) => void;
  onOpenTheirs: () => void;
};

function Outcome({ result: { task, reply }, takeOff, busy, onKeepMine, onOpenTheirs }: OutcomeProps) {
  switch (reply.result) {
    case "done":
      return <Notice tone="done" title={reply.message} />;
    case "signed-out":
      return <LoggedOut then={`press “${task === "unpublish" ? takeOff : buttonNames[task]}” again`} />;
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
          title={task === "publish" ? "This item cannot be published yet." : "This was not saved."}
        >
          <p>{reply.problems.item ?? "Look at the messages below, then try again."}</p>
        </Notice>
      );
    case "saved-elsewhere":
      return (
        <div className="space-y-4">
          <Notice tone="error" title={`This item was saved somewhere else on ${reply.version.savedAt}.`}>
            <p>
              Your text is still here, but it is not saved. If you keep yours, it becomes the newest
              draft, and the other version stays in the history. If you open the other version, what
              you changed in this tab is lost.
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
