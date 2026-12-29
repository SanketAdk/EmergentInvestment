"use client";

import { type Control, useWatch } from "react-hook-form";
import { type EditorValues, toPage } from "@/sections/editor-values";
import { useAskBeforeLeaving } from "./ask-before-leaving";

type Props = {
  control: Control<EditorValues>;
  /** The page as it was last saved, as text. */
  saved: string;
  /** True just before leaving on purpose. */
  leaving: boolean;
};

/** Shows whether everything is saved, and asks before leaving if it is not. */
export function UnsavedChanges({ control, saved, leaving }: Props) {
  const values = useWatch({ control }) as unknown as EditorValues;
  const unsaved = JSON.stringify(toPage(values)) !== saved;

  useAskBeforeLeaving(unsaved && !leaving);

  return (
    <p className="text-small font-bold">
      {unsaved ? "You have changes that are not saved." : "Everything is saved."}
    </p>
  );
}
