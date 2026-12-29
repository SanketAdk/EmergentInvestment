import { z } from "zod";

/** Who may read an exclusive item: all investors, or exactly these. */
export const readersShape = z.object({
  everyone: z.boolean(),
  investors: z.array(z.uuid()).max(2000),
});
export type Readers = z.infer<typeof readersShape>;

/** Nobody at all, so far. */
export const hasNoReaders = ({ everyone, investors }: Readers) =>
  !everyone && investors.length === 0;

export function readersText(readers: Readers): string {
  if (readers.everyone) return "All investors can read it";
  const count = readers.investors.length;
  if (count === 0) return "Nobody can read it yet";
  return count === 1 ? "1 investor can read it" : `${count} investors can read it`;
}

/** The same people, in whatever order. */
export const sameReaders = (a: Readers, b: Readers) =>
  a.everyone === b.everyone &&
  [...a.investors].sort().join() === [...b.investors].sort().join();
