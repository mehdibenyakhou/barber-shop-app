import type { ReactNode } from "react";
import type { Block } from "@/features/booking/calendar";
import { GridScroller } from "./grid-scroller";

/** Height of one minute: a quarter of an hour is 36 px, enough for a thumb. */
const REM_PER_MINUTE = 2.25 / 15;

export type GridColumn = {
  key: string;
  title: ReactNode;
  /** The column to show first. */
  current?: boolean;
  open: readonly Block[];
  off: readonly Block[];
  children: ReactNode;
};

type Props = {
  label: string;
  hours: Block;
  columns: GridColumn[];
  testId: string;
  /** "wide" columns hold names; "narrow" ones only times: 3 on a phone, 7 on a computer. */
  size?: "narrow" | "wide";
  /** Buttons to move sideways, when there are more columns than a phone shows. */
  arrows?: boolean;
};

/** Places something in a column from its start and end times. */
export const place = (block: Block, hours: Block) => ({
  top: `${(block.start - hours.start) * REM_PER_MINUTE}rem`,
  height: `${(block.end - block.start) * REM_PER_MINUTE}rem`,
});

const hourLabel = (minute: number) => `${String(minute / 60).padStart(2, "0")}:00`;

/** Calendar with the hours down the side, one column per day or per barber. */
export function TimeGrid({ label, hours, columns, testId, size = "narrow", arrows = false }: Props) {
  const height = `${(hours.end - hours.start) * REM_PER_MINUTE}rem`;
  const marks = Array.from({ length: (hours.end - hours.start) / 60 }, (_, i) => hours.start + i * 60);
  const width =
    size === "narrow"
      ? "w-[calc((100cqw-3rem)/3)] @2xl:w-[calc((100cqw-3rem)/7)]"
      : "w-[max(9rem,calc((100cqw-3rem)/3))] @4xl:w-[max(9rem,calc((100cqw-3rem)/7))]";
  return (
    <GridScroller label={label} arrows={arrows && columns.length > 3} start={columns.find((c) => c.current)?.key}>
      <div className="flex w-max min-w-full">
        <div aria-hidden className="sticky start-0 z-30 w-12 shrink-0 bg-surface text-xs text-neutral-500 tabular-nums" dir="ltr">
          <div className="sticky top-0 z-10 h-14 border-b border-line bg-surface" />
          <div className="relative" style={{ height }}>
            {marks.map((m) => (
              <span key={m} className="absolute inset-x-0 pt-1 text-center" style={{ top: place({ start: m, end: m }, hours).top }}>
                {hourLabel(m)}
              </span>
            ))}
          </div>
        </div>
        {columns.map((column) => (
          <section key={column.key} data-testid={testId} data-key={column.key} className={`shrink-0 grow snap-start border-s border-line ${width}`}>
            <h3
              aria-current={column.current ? "date" : undefined}
              className={`sticky top-0 z-20 flex h-14 items-center justify-center border-b border-line bg-surface px-1 text-center text-sm leading-tight ${column.current ? "text-gold-light" : ""}`}
            >
              {column.title}
            </h3>
            <div className="relative overflow-hidden bg-background" style={{ height }}>
              {column.open.map((b) => (
                <div key={b.start} aria-hidden className="absolute inset-x-0 bg-neutral-100" style={place(b, hours)} />
              ))}
              {column.off.map((b) => (
                <div key={b.start} aria-hidden className="absolute inset-x-0 bg-background" style={place(b, hours)} />
              ))}
              {marks.map((m) => (
                <div key={m} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ top: place({ start: m, end: m }, hours).top }} />
              ))}
              {column.children}
            </div>
          </section>
        ))}
      </div>
    </GridScroller>
  );
}

/** Colours of the calendar, in words. */
export function GridLegend({ items }: { items: { label: string; swatch: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-neutral-600">
      {items.map(({ label, swatch }) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden className={`size-4 rounded-md border ${swatch}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}
