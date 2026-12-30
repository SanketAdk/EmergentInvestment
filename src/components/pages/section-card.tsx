"use client";

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { DragEvent } from "react";
import { type UseFormReturn, useWatch } from "react-hook-form";
import { Button } from "@/components/button";
import { CheckField, SelectField } from "@/components/form-field";
import { Notice } from "@/components/notice";
import type { Problems } from "@/lib/pages/draft";
import type { EditorValues, SectionValues } from "@/sections/editor-values";
import { forms } from "@/sections/forms";
import { definitions } from "@/sections/registry";

const themes = [
  { value: "light", label: "Light: black on white" },
  { value: "dark", label: "Dark: white on black" },
] as const;

const damage: Record<Exclude<SectionValues["problem"], "">, string> = {
  damaged: "Something in it is damaged, so it cannot be read.",
  unknown: "It is of a kind that this site does not know.",
  newer: "It was made with a newer version of this site.",
};

type Props = {
  index: number;
  count: number;
  section: SectionValues;
  form: UseFormReturn<EditorValues>;
  problems: Problems;
  isOpen: boolean;
  isTarget: boolean;
  onToggle: () => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onDragStart: () => void;
  onDragOver: () => boolean;
  /** False when it is not a section that was dropped. */
  onDrop: () => boolean;
  onDragEnd: () => void;
};

/** One section in the editor. Buttons do everything that dragging does. */
export function SectionCard({
  index,
  count,
  section,
  form,
  problems,
  isOpen,
  isTarget,
  onToggle,
  onMove,
  onDuplicate,
  onRemove,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: Props) {
  const { id, type, problem } = section;
  const heading = useWatch({ control: form.control, name: `sections.${index}.content.heading` });
  const hidden = useWatch({ control: form.control, name: `sections.${index}.hidden` });
  const number = index + 1;
  const place = `section ${number}`;
  const name = type ? definitions[type].name : "Damaged section";
  const Form = type ? forms[type] : null;
  const wholeProblem = problems[id];

  return (
    <li
      aria-label={`Section ${number}: ${name}`}
      onDragOver={(event: DragEvent) => {
        if (onDragOver()) event.preventDefault();
      }}
      onDrop={(event: DragEvent) => {
        // A dropped word belongs to the field it was dropped on.
        if (onDrop()) event.preventDefault();
      }}
      className={`border-2 p-4 ${isTarget ? "border-dashed border-ink" : "border-control"}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span
          draggable
          aria-hidden="true"
          title="Drag to move"
          data-testid="drag-handle"
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", "");
            const card = event.currentTarget.closest("li");
            if (card) event.dataTransfer.setDragImage(card, 20, 20);
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          className="cursor-grab p-2"
        >
          <GripVertical className="size-5" />
        </span>
        <h3 className="min-w-40 flex-1 text-lead font-bold wrap-anywhere">
          {number}. {name}
          {heading ? <span className="font-normal">: {heading}</span> : null}
          {hidden && !problem ? <span className="font-normal"> (hidden)</span> : null}
        </h3>
        <div className="flex flex-wrap gap-2">
          {Form ? (
            <Button
              size="small"
              aria-expanded={isOpen}
              aria-controls={`${id}-fields`}
              aria-label={isOpen ? `Close ${place}` : `Edit ${place}`}
              onClick={onToggle}
            >
              {isOpen ? "Close" : "Edit"}
            </Button>
          ) : null}
          <Button
            id={`${id}-up`}
            size="small"
            variant="outline"
            aria-label={`Up: move ${place}`}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowUp aria-hidden="true" className="size-4" />
            Up
          </Button>
          <Button
            id={`${id}-down`}
            size="small"
            variant="outline"
            aria-label={`Down: move ${place}`}
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            <ArrowDown aria-hidden="true" className="size-4" />
            Down
          </Button>
          {Form ? (
            <Button
              size="small"
              variant="outline"
              aria-label={`Duplicate ${place}`}
              onClick={onDuplicate}
            >
              Duplicate
            </Button>
          ) : null}
          <Button size="small" variant="outline" aria-label={`Remove ${place}`} onClick={onRemove}>
            Remove
          </Button>
        </div>
      </div>

      {problem ? (
        <div className="mt-4">
          <Notice tone="error" title="Visitors do not see this section">
            <p>
              {damage[problem]} The rest of the page is not affected. Remove this section to save your
              changes to the page, then add it again if you need it.
            </p>
          </Notice>
        </div>
      ) : null}
      {wholeProblem ? (
        <p role="alert" className="mt-4 font-bold">
          {wholeProblem}
        </p>
      ) : null}

      {Form && type ? (
        // Closed sections stay in the page, so that what was typed is kept.
        <div id={`${id}-fields`} hidden={!isOpen} className="mt-6 space-y-6 border-t border-line pt-6">
          <Form
            id={id}
            path={`sections.${index}.content`}
            form={form}
            errorOf={(field) => problems[`${id}.${field}`]}
          />
          <SelectField
            {...form.register(`sections.${index}.arrangement`)}
            id={`${id}-arrangement`}
            label="Layout"
            options={definitions[type].arrangements}
          />
          <SelectField
            {...form.register(`sections.${index}.theme`)}
            id={`${id}-theme`}
            label="Colours"
            options={themes}
          />
          <CheckField
            {...form.register(`sections.${index}.hidden`)}
            id={`${id}-hidden`}
            label="Hide this section from visitors"
          />
        </div>
      ) : null}
    </li>
  );
}
