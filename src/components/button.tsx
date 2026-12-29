import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "solid" | "outline";

const base =
  "inline-flex min-h-12 items-center justify-center border-2 px-6 py-3 text-body font-bold";

const variants: Record<Variant, string> = {
  solid:
    "border-ink bg-ink text-surface hover:bg-surface hover:text-ink focus-visible:outline-ink",
  outline: "border-ink bg-surface text-ink hover:bg-ink hover:text-surface focus-visible:outline-ink",
};

const unavailable =
  "cursor-not-allowed border-dashed border-control bg-surface text-muted";

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  /** Shows that the action is running and stops a second press. */
  working?: boolean;
};

export function Button({
  variant = "solid",
  working = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const off = disabled || working;
  return (
    <button
      {...rest}
      type={type}
      disabled={off}
      aria-busy={working || undefined}
      className={`${base} ${off ? unavailable : `cursor-pointer ${variants[variant]}`} ${className}`}
    >
      {working ? "Working…" : children}
    </button>
  );
}

/** For a link that must look like a button but cannot be a ButtonLink. */
export const buttonStyle = (variant: Variant) => `${base} ${variants[variant]}`;

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant };

export function ButtonLink({
  variant = "solid",
  className = "",
  ...rest
}: ButtonLinkProps) {
  return (
    <Link {...rest} className={`${buttonStyle(variant)} ${className}`} />
  );
}
