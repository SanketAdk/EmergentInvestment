import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";

type Tone = "info" | "error" | "done";

const icons = { info: Info, error: CircleAlert, done: CircleCheck };

type Props = { tone?: Tone; title: string; children?: ReactNode };

export function Notice({ tone = "info", title, children }: Props) {
  const Icon = icons[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex max-w-text items-start gap-4 border-ink p-5 ${
        tone === "error" ? "border-4" : "border-2"
      }`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {children ? <div className="mt-1">{children}</div> : null}
      </div>
    </div>
  );
}
