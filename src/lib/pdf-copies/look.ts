/**
 * How the mark on a copy looks. Change it here, and nowhere else. After a change,
 * make samples and look at them:
 * COPY_SAMPLES=~/some-folder npx vitest run src/lib/pdf-copies
 */
export const look = {
  /** The large slanted text: 0 is invisible, 1 is solid. */
  strength: 0.13,
  /** Its size: 1 is normal, 0.5 half as large. */
  size: 1,
  /** The line below the page, in points on a page of A4. */
  lineSize: 8.5,
};
export type Look = typeof look;
