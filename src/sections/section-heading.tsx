export function SectionHeading({ id, children }: { id: string; children: string }) {
  return (
    <h2
      id={id}
      className="max-w-[20ch] text-heading font-extrabold tracking-tight wrap-break-word"
    >
      {children}
    </h2>
  );
}
