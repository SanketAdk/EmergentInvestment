import { GemMark } from "./gem-mark";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-3">
      <GemMark className="h-9 w-auto shrink-0" />
      <span className="font-bold leading-none tracking-tight">
        <span className="block text-title leading-none">Emergent</span>
        <span className="block text-body leading-none">Investment</span>
      </span>
    </span>
  );
}
