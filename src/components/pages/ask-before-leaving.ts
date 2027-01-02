import { useEffect } from "react";
import { leavesPrivateArea } from "@/components/full-load";

const question = "You have changes that are not saved. Leave this page and lose them?";

/** While `unsaved`, asks before anything that would lose what is on the screen. */
export function useAskBeforeLeaving(unsaved: boolean): void {
  useEffect(() => {
    if (!unsaved) return;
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
      // A full page load: the browser itself asks.
      if (leavesPrivateArea(link)) return;
      if (!window.confirm(question)) stop(event);
    };
    // Logging out is a form. One that saves without leaving says so: `data-stays-here`.
    const onSubmit = (event: SubmitEvent) => {
      if (event.target instanceof HTMLFormElement && "staysHere" in event.target.dataset) return;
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
  }, [unsaved]);
}
