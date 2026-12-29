import Link from "next/link";
import type { ComponentProps } from "react";

export function TextLink({
  className = "",
  ...rest
}: ComponentProps<typeof Link>) {
  return (
    <Link
      {...rest}
      className={`inline-block py-1 underline decoration-2 underline-offset-4 hover:decoration-4 ${className}`}
    />
  );
}
