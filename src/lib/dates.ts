/** Such as "29 December 2026 at 14:32", in Kathmandu. */
export const dateAndTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Kathmandu",
});
