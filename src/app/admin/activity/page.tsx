import type { Metadata } from "next";
import { Button } from "@/components/button";
import { FormField, SelectField } from "@/components/form-field";
import { PageHeading } from "@/components/page-heading";
import { PagesOf } from "@/components/pages-of";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { actionGroups } from "@/lib/activity/labels";
import { activityFilter, entriesPerPage, listActivity } from "@/lib/activity/list";
import { requireManager } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity log", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

export default async function ActivityPage({ searchParams }: Props) {
  await requireManager();
  const filter = activityFilter.parse(await searchParams);
  const { entries, total } = await listActivity(filter);
  const { about, from, to, page } = filter;
  return (
    <StaffShell area="Site management" current="/admin" logOutTo="/admin">
      <TextLink href="/admin">Website</TextLink>
      <div className="mt-4">
        <PageHeading title="Activity log">
          <p>
            What staff changed or opened, when and on what kind of device. Nothing here can be
            changed or deleted. Entries go by themselves after 24 months. Draft saves of one hour
            are one entry.
          </p>
        </PageHeading>
      </div>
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
      {entries.length === 0 ? (
        <p className="mt-10 text-muted">Nothing was found.</p>
      ) : (
        <div className="mt-10 overflow-x-auto" tabIndex={0} role="region" aria-label="Entries">
          <table className="w-full min-w-2xl border-collapse text-left text-small">
            <thead>
              <tr className="border-b-2 border-ink">
                {["When", "What", "About", "Who", "Device"].map((title) => (
                  <th key={title} scope="col" className="py-2 pr-6 font-bold">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map(({ id, when, what, about: target, who, role, device }) => (
                <tr key={id} className="border-b border-line align-top">
                  <td className="py-2 pr-6">{when}</td>
                  <td className="py-2 pr-6">{what}</td>
                  <td className="py-2 pr-6 wrap-anywhere">{target}</td>
                  <td className="py-2 pr-6 wrap-anywhere">
                    {who}
                    {role ? <span className="block text-muted">{role}</span> : null}
                  </td>
                  <td className="py-2 pr-6">{device}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PagesOf
        page={page}
        total={total}
        perPage={entriesPerPage}
        href={(next) => `/admin/activity?${new URLSearchParams({ about, from, to, page: String(next) })}`}
      />
    </StaffShell>
  );
}
