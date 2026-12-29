"use client";

import { useEffect } from "react";
import { type Control, useWatch } from "react-hook-form";
import { type EditorValues, toPage } from "@/sections/editor-values";

type Props = {
  control: Control<EditorValues>;
  /** The page as it was last saved, as text. */
  saved: string;
  /** True just before leaving on purpose. */
  leaving: boolean;
};

const question = "You have changes that are not saved. Leave this page and lose them?";

/** Shows whether everything is saved, and asks before leaving if it is not. */
export function UnsavedChanges({ control, saved, leaving }: Props) {
  const values = useWatch({ control }) as unknown as EditorValues;
  const unsaved = JSON.stringify(toPage(values)) !== saved;

  useEffect(() => {
    if (!unsaved || leaving) return;
    const stop = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    // Closing, reloading, going back, or opening another site.
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // Links inside the site do not reload the page, so the browser does not ask.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
      if (link.closest(".rich-editor") || link.getAttribute("href")?.startsWith("#")) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      if (!window.confirm(question)) stop(event);
    };
    // The only form on this screen is the one that logs out.
    const onSubmit = (event: SubmitEvent) => {
      if (!window.confirm(question)) stop(event);
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [unsaved, leaving]);

  return (
    <p className="text-small font-bold">
      {unsaved ? "You have changes that are not saved." : "Everything is saved."}
    </p>
  );
}
