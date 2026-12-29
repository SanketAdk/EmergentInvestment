import type { FormState } from "@/lib/auth/types";
import { Notice } from "./notice";

/** The result of a form, read out by screen readers when it appears. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <Notice tone="error" title={state.error} />;
  if (state.done) return <Notice tone="done" title={state.done} />;
  return null;
}
