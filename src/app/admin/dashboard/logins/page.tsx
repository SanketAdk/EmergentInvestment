import type { Metadata } from "next";
import { Button } from "@/components/button";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { EntriesTable, Person } from "@/components/dashboard/entries-table";
import { FormField, SelectField } from "@/components/form-field";
import { PagesOf } from "@/components/pages-of";
import { requireManager } from "@/lib/auth/session";
import { listLogins, loginFilter, loginsPerPage } from "@/lib/logins/list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Logins", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

export default async function LoginsPage({ searchParams }: Props) {
  await requireManager();
  const filter = loginFilter.parse(await searchParams);
  const { entries, total, more } = await listLogins(filter);
  const { show, who, from, to, page } = filter;
  return (
    <DashboardShell
      current="/admin/dashboard/logins"
      title="Logins"
      about="Who logged in, and what failed. Staff count as logged in only after the code from their authenticator. For an unknown account, what was typed is not kept. Entries go by themselves after 12 months."
    >
      {/* An ordinary form, so it works before any script has loaded. */}
      <form method="get" className="mt-10 grid gap-4 md:grid-cols-[1fr_1fr_1fr_1fr_auto] md:items-end">
        <SelectField
          id="show"
          name="show"
          label="Show"
          defaultValue={show}
          options={[
            { value: "", label: "Everything" },
            { value: "ok", label: "Logged in" },
            { value: "failed", label: "Failed" },
          ]}
        />
        <SelectField
          id="who"
          name="who"
          label="Who"
          defaultValue={who}
          options={[
            { value: "", label: "Everybody" },
            { value: "staff", label: "Staff" },
            { value: "investor", label: "Investors" },
            { value: "unknown", label: "Unknown accounts" },
          ]}
        />
        <FormField name="from" type="date" label="From" defaultValue={from} />
        <FormField name="to" type="date" label="To" defaultValue={to} />
        <Button type="submit">Show</Button>
      </form>
      {more > 0 && show !== "ok" ? (
        <p className="mt-10 font-bold">
          {more.toLocaleString("en-GB")} more failed logins in this time are only counted, because
          there were too many in a day.
        </p>
      ) : null}
      <EntriesTable
        titles={["When", "Who", "Result", "Where", "Device"]}
        rows={entries.map(({ id, when, who: name, role, outcome, where, device }) => ({
          id,
          cells: [when, <Person key="who" name={name} role={role} />, outcome, where, device],
        }))}
      />
      <PagesOf
        page={page}
        total={total}
        perPage={loginsPerPage}
        href={(next) =>
          `/admin/dashboard/logins?${new URLSearchParams({ show, who, from, to, page: String(next) })}`
        }
      />
    </DashboardShell>
  );
}
