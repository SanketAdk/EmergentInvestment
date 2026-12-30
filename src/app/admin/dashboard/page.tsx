import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { MonthChart } from "@/components/dashboard/month-chart";
import { requireManager } from "@/lib/auth/session";
import { compareText } from "@/lib/traffic/compare";
import { readTraffic } from "@/lib/traffic/report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Traffic", robots: { index: false } };

const kinds = [
  { key: "views", label: "Page views" },
  { key: "visitors", label: "Visitors, estimated" },
  { key: "downloads", label: "PDF downloads" },
] as const;
const number = (value: number) => value.toLocaleString("en-GB");
const fullDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

export default async function TrafficPage() {
  await requireManager();
  const { since, today, thisMonth, lastMonth, months, pages, files } = await readTraffic();
  return (
    <DashboardShell
      current="/admin/dashboard"
      title="Traffic"
      about="How often the public pages were opened. Days are those of Kathmandu. Staff and known search robots are not counted. Nothing about a single visitor is stored, so the number of visitors is an estimate."
    >
      <p className="mt-4 text-small text-muted">
        {since ? `Counted since ${fullDate.format(new Date(`${since}T00:00:00Z`))}.` : "Nothing has been counted yet."}
      </p>
      <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
        {kinds.map(({ key, label }) => (
          <div key={key} className="border-t-2 border-ink pt-4">
            <dt className="font-bold">{label}, this month</dt>
            <dd className="text-title font-bold tabular-nums">{number(thisMonth[key])}</dd>
            <dd className="text-small">{compareText(thisMonth[key], lastMonth[key])}</dd>
            <dd className="mt-2 text-small text-muted">Today: {number(today[key])}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-16">
        <h2 className="text-title font-bold">The last 12 months</h2>
        <MonthChart months={months} />
      </section>
      <div className="mt-16 grid gap-x-12 gap-y-16 md:grid-cols-2">
        <section>
          <h2 className="text-title font-bold">Pages opened most this month</h2>
          <Ranking rows={pages.map(({ path, times }) => ({ name: path, times }))} />
        </section>
        <section>
          <h2 className="text-title font-bold">PDFs downloaded most this month</h2>
          <Ranking
            rows={files.map(({ title, isPublic, times }) => ({
              name: isPublic ? title : `${title} (for investors only)`,
              times,
            }))}
          />
        </section>
      </div>
    </DashboardShell>
  );
}

function Ranking({ rows }: { rows: { name: string; times: number }[] }) {
  if (rows.length === 0) return <p className="mt-6 text-muted">Nothing yet.</p>;
  return (
    <ol className="mt-6 border-t-2 border-ink text-small">
      {rows.map(({ name, times }, index) => (
        <li key={index} className="flex justify-between gap-6 border-b border-line py-2">
          <span className="min-w-0 wrap-anywhere">{name}</span>
          <span className="tabular-nums">{number(times)}</span>
        </li>
      ))}
    </ol>
  );
}
