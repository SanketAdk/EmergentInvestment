import { useWatch } from "react-hook-form";
import { Button } from "@/components/button";
import { FormField, TextAreaField } from "@/components/form-field";
import type { SectionFormProps } from "../editor-values";
import { mostPrinciples } from "./schema";

type Item = { title: string; text: string };

export function PrinciplesForm({ id, path, form, errorOf }: SectionFormProps) {
  const items = (useWatch({ control: form.control, name: `${path}.items` }) ?? []) as Item[];
  const set = (next: Item[]) => form.setValue(`${path}.items`, next, { shouldDirty: true });
  const change = (place: number, values: Partial<Item>) =>
    set(items.map((item, index) => (index === place ? { ...item, ...values } : item)));
  const error = errorOf("items");

  return (
    <>
      <FormField
        {...form.register(`${path}.heading`)}
        id={`${id}-heading`}
        label="Heading"
        hint="You may leave it empty."
        error={errorOf("heading")}
      />
      {items.map((item, index) => (
        <fieldset key={index} className="max-w-text space-y-4 border-2 border-control p-4">
          <legend className="px-2 font-bold">Principle {index + 1}</legend>
          <FormField
            name={`${id}-title-${index}`}
            label="Title"
            value={item.title}
            maxLength={120}
            error={error && !item.title ? error : undefined}
            onChange={(event) => change(index, { title: event.target.value })}
          />
          <TextAreaField
            name={`${id}-text-${index}`}
            id={`${id}-text-${index}`}
            label="Text"
            hint="You may leave it empty."
            value={item.text}
            maxLength={600}
            onChange={(event) => change(index, { text: event.target.value })}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="small"
              variant="outline"
              aria-label={`Up: move principle ${index + 1}`}
              disabled={index === 0}
              onClick={() => set(items.toSpliced(index, 1).toSpliced(index - 1, 0, item))}
            >
              Up
            </Button>
            <Button
              size="small"
              variant="outline"
              aria-label={`Remove principle ${index + 1}`}
              onClick={() => set(items.toSpliced(index, 1))}
            >
              Remove
            </Button>
          </div>
        </fieldset>
      ))}
      {error && items.length === 0 ? (
        <p role="alert" className="font-bold">
          {error}
        </p>
      ) : null}
      <Button
        size="small"
        variant="outline"
        disabled={items.length >= mostPrinciples}
        onClick={() => set([...items, { title: "", text: "" }])}
      >
        Add a principle
      </Button>
    </>
  );
}
