import type { TrafficReport } from "@/lib/traffic/report";
import { monthText } from "@/lib/traffic/compare";

/**
 * Views of the last 12 months as bars. The numbers stand beside them as text, so
 * the bars themselves are left out for a screen reader.
 */
export function MonthChart({ months }: { months: TrafficReport["months"] }) {
  const most = Math.max(1, ...months.map(({ views }) => views));
  return (
    <table className="mt-6 w-full border-collapse text-left text-small">
      <thead>
        <tr className="border-b-2 border-ink align-bottom">
          <th scope="col" className="w-36 py-2 pr-4 font-bold">Month</th>
          <th scope="col" className="py-2 pr-4 text-right font-bold md:w-24">Views</th>
          <th scope="col" className="py-2 text-right font-bold md:w-32 md:pr-6">Visitors</th>
          <td aria-hidden="true" className="hidden md:table-cell" />
        </tr>
      </thead>
      <tbody>
        {months.map(({ month, views, visitors }) => (
          <tr key={month} className="border-b border-line">
            <th scope="row" className="py-2 pr-4 font-normal whitespace-nowrap">{monthText(month)}</th>
            <td className="py-2 pr-4 text-right tabular-nums">{views.toLocaleString("en-GB")}</td>
            <td className="py-2 text-right tabular-nums md:pr-6">{visitors.toLocaleString("en-GB")}</td>
            <td aria-hidden="true" className="hidden py-2 md:table-cell">
              <div className="h-4 bg-ink" style={{ width: `${(views / most) * 100}%` }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
