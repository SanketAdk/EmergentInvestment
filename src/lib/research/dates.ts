/*
 * Research has a calendar date and no time. In the database it is the start of
 * that day in Kathmandu.
 */

const day = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kathmandu",
});

/** The calendar date in Kathmandu at this moment, as YYYY-MM-DD. */
export const dayInKathmandu = (time: string | Date = new Date()): string =>
  day.format(new Date(time));
