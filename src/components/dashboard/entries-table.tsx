import type { ReactNode } from "react";

type Props = { titles: readonly string[]; rows: readonly { id: number; cells: readonly ReactNode[] }[] };

/** A long list that scrolls sideways on a phone, also by keyboard. */
export function EntriesTable({ titles, rows }: Props) {
  if (rows.length === 0) return <p className="mt-10 text-muted">Nothing was found.</p>;
  return (
    <div className="mt-10 overflow-x-auto" tabIndex={0} role="region" aria-label="Entries">
      <table className="w-full min-w-2xl border-collapse text-left text-small">
        <thead>
          <tr className="border-b-2 border-ink">
            {titles.map((title) => (
              <th key={title} scope="col" className="py-2 pr-6 font-bold">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr key={id} className="border-b border-line align-top">
              {cells.map((cell, index) => (
                <td key={titles[index]} className="py-2 pr-6 wrap-anywhere">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Person({ name, role }: { name: string; role: string }) {
  return (
    <>
      {name}
      {role ? <span className="block text-muted">{role}</span> : null}
    </>
  );
}
