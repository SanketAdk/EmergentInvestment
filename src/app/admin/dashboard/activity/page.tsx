import type { Metadata } from "next";
import { Button } from "@/components/button";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { EntriesTable, Person } from "@/components/dashboard/entries-table";
import { FormField, SelectField } from "@/components/form-field";
import { PagesOf } from "@/components/pages-of";
import { actionGroups } from "@/lib/activity/labels";
import { activityFilter, entriesPerPage, listActivity } from "@/lib/activity/list";
import { requireManager } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

export default async function ActivityPage({ searchParams }: Props) {
  await requireManager();
  const filter = activityFilter.parse(await searchParams);
  const { entries, total } = await listActivity(filter);
  const { about, from, to, page } = filter;
  return (
    <DashboardShell
      current="/admin/dashboard/activity"
      title="Activity"
      about="What staff changed or opened, when and on what kind of device. Nothing here can be changed or deleted. Entries go by themselves after 24 months. Draft saves of one hour are one entry."
    >
      {/* An ordinary form, so it works before any script has loaded. */}
      <form method="get" className="mt-10 grid gap-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
        <SelectField
          id="about"
          name="about"
          label="Show"
          defaultValue={about}
          options={[
            { value: "", label: "Everything" },
            ...Object.entries(actionGroups).map(([value, label]) => ({ value, label })),
          ]}
        />
        <FormField name="from" type="date" label="From" defaultValue={from} />
        <FormField name="to" type="date" label="To" defaultValue={to} />
        <Button type="submit">Show</Button>
      </form>
      <EntriesTable
        titles={["When", "What", "About", "Who", "Device"]}
        rows={entries.map(({ id, when, what, about: target, who, role, device }) => ({
          id,
          cells: [when, what, target, <Person key="who" name={who} role={role} />, device],
        }))}
      />
      <PagesOf
        page={page}
        total={total}
        perPage={entriesPerPage}
        href={(next) =>
          `/admin/dashboard/activity?${new URLSearchParams({ about, from, to, page: String(next) })}`
        }
      />
    </DashboardShell>
  );
}
