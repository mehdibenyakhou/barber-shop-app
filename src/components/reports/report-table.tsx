import type { ReactNode } from "react";

type Props = {
  id: string;
  title: string;
  note?: string;
  /** The first column names the row; the others are figures. */
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  total?: ReactNode[];
  empty: string;
  download?: { href: string; label: string };
};

export function ReportTable({ id, title, note, head, rows, total, empty, download }: Props) {
  return (
    <section className="card flex min-w-0 flex-col gap-4" aria-labelledby={id} data-testid={id}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="section-title">
          {title}
        </h2>
        {download && rows.length > 0 ? (
          <a href={download.href} download className="btn btn-ghost btn-sm" aria-label={`${download.label}, ${title}`}>
            {download.label}
          </a>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-600">{empty}</p>
      ) : (
        // Focusable, so the hidden columns can be reached with the keyboard too.
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-labelledby={id}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-neutral-500">
                {head.map((name, i) => (
                  <th key={name} scope="col" className={`py-2 font-normal ${i === 0 ? "text-start" : "ps-4 text-end whitespace-nowrap"}`}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.key}>
                  {row.cells.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" className="min-w-28 py-2.5 text-start font-medium">
                        {cell}
                      </th>
                    ) : (
                      <td key={i} className="py-2.5 ps-4 text-end whitespace-nowrap">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
            {total ? (
              <tfoot>
                <tr className="border-t border-line-strong font-semibold">
                  {total.map((cell, i) => (
                    <td key={i} className={`py-2.5 ${i === 0 ? "" : "ps-4 text-end whitespace-nowrap"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}
      {note ? <p className="text-xs text-neutral-500">{note}</p> : null}
    </section>
  );
}
