import { CircleAlert, CircleCheck } from "lucide-react";
import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "id" | "name"> & {
  name: string;
  /** Needed only if the same name appears twice on a page. */
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  done?: string;
};

export function FormField({
  name,
  id = name,
  label,
  hint,
  error,
  done,
  className = "",
  ...rest
}: Props) {
  const hintId = `${id}-hint`;
  const messageId = `${id}-message`;
  const message = error ?? done;
  const describedBy = [hint && hintId, message && messageId]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`max-w-text ${className}`}>
      <label htmlFor={id} className="block font-bold">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="text-small text-muted">
          {hint}
        </p>
      ) : null}
      <input
        {...rest}
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`mt-2 block min-h-12 w-full bg-surface px-4 py-2 text-body text-ink disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted ${
          error ? "border-4 border-ink" : "border-2 border-control"
        }`}
      />
      {message ? (
        <p
          id={messageId}
          className="mt-2 flex items-start gap-2 text-small font-bold"
        >
          {error ? (
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          ) : (
            <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          )}
          <span>
            {error ? <span className="sr-only">Error: </span> : null}
            {message}
          </span>
        </p>
      ) : null}
    </div>
  );
}
