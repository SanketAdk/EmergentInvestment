import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "solid" | "outline";

type Size = "normal" | "small";

const base = "inline-flex items-center justify-center gap-2 border-2 font-bold";

const sizes: Record<Size, string> = {
  normal: "min-h-12 px-6 py-3 text-body",
  small: "min-h-10 px-3 py-1 text-small",
};

const variants: Record<Variant, string> = {
  solid:
    "border-ink bg-ink text-surface hover:bg-surface hover:text-ink focus-visible:outline-ink",
  outline: "border-ink bg-surface text-ink hover:bg-ink hover:text-surface focus-visible:outline-ink",
};

const unavailable =
  "cursor-not-allowed border-dashed border-control bg-surface text-muted";

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  /** Shows that the action is running and stops a second press. */
  working?: boolean;
};

export function Button({
  variant = "solid",
  size = "normal",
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
      className={`${base} ${sizes[size]} ${off ? unavailable : `cursor-pointer ${variants[variant]}`} ${className}`}
    >
      {working ? "Working…" : children}
    </button>
  );
}

/** For a link that must look like a button but cannot be a ButtonLink. */
export const buttonStyle = (variant: Variant, size: Size = "normal") =>
  `${base} ${sizes[size]} ${variants[variant]}`;

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({
  variant = "solid",
  size = "normal",
  className = "",
  ...rest
}: ButtonLinkProps) {
  return (
    <Link {...rest} className={`${buttonStyle(variant, size)} ${className}`} />
  );
}
