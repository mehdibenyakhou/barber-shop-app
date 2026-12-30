import { niceCeiling } from "@/features/reports/report";

export type Column = {
  key: string;
  /** Under the column; left out when there are too many to fit. */
  label: string;
  title: string;
  /** Bottom to top. */
  values: number[];
  /** Lines of the bubble shown on the column. */
  details: string[];
};

type Props = {
  /** Says what the chart shows to those who can't see it; the figures are in the tables. */
  label: string;
  columns: Column[];
  formatTick: (value: number) => string;
  className?: string;
};

/** Series colours, checked for contrast on the cards and for colour-blind readers. */
export const SERIES = ["bg-[#c08d35]", "bg-[#3987e5]"] as const;

/** Columns stacked by series, drawn on the server. Pointing at (or tapping) one shows its figures. */
export function ColumnChart({ label, columns, formatTick, className }: Props) {
  const top = niceCeiling(Math.max(...columns.map((c) => c.values.reduce((a, b) => a + b, 0))));
  // A phone fits about 7 labels: name one column out of so many.
  const every = columns.length <= 7 ? 1 : Math.ceil(columns.length / 6);
  return (
    <div role="img" aria-label={label} className={`flex gap-3 text-xs text-neutral-500 ${className ?? ""}`}>
      <div className="flex h-48 flex-col justify-between text-end tabular-nums" aria-hidden>
        {[top, top / 2, 0].map((tick) => (
          <span key={tick} className="-my-2 leading-4 whitespace-nowrap">
            {formatTick(tick)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1" aria-hidden>
        <div className="relative flex h-48 items-stretch border-y border-neutral-200">
          <span className="absolute inset-x-0 top-1/2 border-t border-neutral-200" />
          {columns.map((column, i) => (
            <div key={column.key} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end px-px hover:bg-neutral-100/60" data-testid="chart-column">
              <div className="relative flex h-full w-full max-w-6 flex-col-reverse gap-0.5">
                {column.values.map((value, s) =>
                  value > 0 ? (
                    <span
                      key={s}
                      className={`${SERIES[s]} ${column.values.slice(s + 1).some((v) => v > 0) ? "" : "rounded-t-[4px]"}`}
                      style={{ height: `${(value / top) * 100}%`, minHeight: 2 }}
                    />
                  ) : null,
                )}
              </div>
              <div
                className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md border border-line-strong bg-surface-raised px-3 py-2 whitespace-nowrap text-neutral-700 group-hover:block ${
                  i < columns.length / 3 ? "start-0" : i > (columns.length * 2) / 3 ? "end-0" : ""
                }`}
              >
                <p className="font-medium text-foreground">{column.title}</p>
                {column.details.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex pt-2">
          {columns.map((column, i) => (
            <span key={column.key} className="flex h-4 min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap">
              {i % every === 0 ? column.label : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
