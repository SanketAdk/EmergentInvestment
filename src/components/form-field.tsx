import { CircleAlert, CircleCheck } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

type FrameProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  done?: string;
  className?: string;
  children: ReactNode;
};

/** For the field itself: ties it to its hint and message, and marks an error. */
export function describeField({ id, hint, error, done }: Omit<FrameProps, "children" | "label">) {
  const describedBy = [hint && `${id}-hint`, (error ?? done) && `${id}-message`]
    .filter(Boolean)
    .join(" ");
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  };
}

export const fieldStyle = (error?: string) =>
  `mt-2 block min-h-12 w-full bg-surface px-4 py-2 text-body text-ink disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted ${
    error ? "border-4 border-ink" : "border-2 border-control"
  }`;

/** The label, hint and message around any kind of field. */
export function FieldFrame({ id, label, hint, error, done, className = "", children }: FrameProps) {
  const message = error ?? done;
  return (
    <div className={`max-w-text ${className}`}>
      <label id={`${id}-label`} htmlFor={id} className="block font-bold">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-small text-muted">
          {hint}
        </p>
      ) : null}
      {children}
      {message ? (
        <p id={`${id}-message`} className="mt-2 flex items-start gap-2 text-small font-bold">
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
  const frame = { id, hint, error, done };
  return (
    <FieldFrame {...frame} label={label} className={className}>
      <input
        {...rest}
        {...describeField(frame)}
        id={id}
        name={name}
        className={fieldStyle(error)}
      />
    </FieldFrame>
  );
}

type TextAreaProps = Omit<ComponentProps<"textarea">, "id"> & Omit<FrameProps, "children">;

export function TextAreaField({ id, label, hint, error, done, className, ...rest }: TextAreaProps) {
  const frame = { id, hint, error, done };
  return (
    <FieldFrame {...frame} label={label} className={className}>
      <textarea rows={4} {...rest} {...describeField(frame)} id={id} className={fieldStyle(error)} />
    </FieldFrame>
  );
}

type SelectProps = Omit<ComponentProps<"select">, "id" | "children"> &
  Omit<FrameProps, "children"> & { options: readonly { value: string; label: string }[] };

export function SelectField({
  id,
  label,
  hint,
  error,
  done,
  className,
  options,
  ...rest
}: SelectProps) {
  const frame = { id, hint, error, done };
  return (
    <FieldFrame {...frame} label={label} className={className}>
      <select {...rest} {...describeField(frame)} id={id} className={fieldStyle(error)}>
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}

type CheckProps = Omit<ComponentProps<"input">, "id" | "type"> & {
  id: string;
  label: string;
  error?: string;
};

export function CheckField({ id, label, error, ...rest }: CheckProps) {
  return (
    <div className="max-w-text">
      <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3">
        <input
          {...rest}
          {...describeField({ id, error })}
          id={id}
          type="checkbox"
          className="size-6 shrink-0 accent-ink"
        />
        <span className="font-bold">{label}</span>
      </label>
      {error ? (
        <p id={`${id}-message`} className="mt-1 flex items-start gap-2 text-small font-bold">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span>
            <span className="sr-only">Error: </span>
            {error}
          </span>
        </p>
      ) : null}
    </div>
  );
}
