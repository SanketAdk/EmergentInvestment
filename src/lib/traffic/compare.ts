/** Such as "12 more than in the same days of last month (+40%)". */
export function compareText(now: number, before: number): string {
  if (now === before) return "The same as in the same days of last month";
  const difference = Math.abs(now - before).toLocaleString("en-GB");
  const words = `${difference} ${now > before ? "more" : "fewer"} than in the same days of last month`;
  if (before === 0) return words;
  const percent = Math.round(((now - before) / before) * 100);
  return `${words} (${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent)}%)`;
}

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
/** "2020-01" as "January 2020". */
export const monthText = (month: string) => monthName.format(new Date(`${month}-01T00:00:00Z`));
