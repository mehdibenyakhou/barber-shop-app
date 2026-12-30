import { getLocale, getTranslations } from "next-intl/server";
import { GridLegend, place, TimeGrid } from "@/components/calendar/time-grid";
import { hoursRange, type CalendarDay } from "@/features/booking/calendar";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatShopTime } from "@/lib/dates";

type Props = {
  label: string;
  columns: (CalendarDay & { key: string; title: React.ReactNode; name: string })[];
  current?: string;
  timeZone: string;
  hrefFor: (column: CalendarDay, start: Date) => string;
};

/** What a client sees: free times to tap, and taken times without a word about who took them. */
export async function BookingCalendar({ label, columns, current, timeZone, hrefFor }: Props) {
  const t = await getTranslations("Calendar");
  const locale = (await getLocale()) as Locale;
  const hours = hoursRange(columns.flatMap((c) => c.open));
  return (
    <div className="flex flex-col gap-4">
      <GridLegend
        items={[
          { label: t("free"), swatch: "border-gold bg-surface" },
          { label: t("taken"), swatch: "border-neutral-400 bg-neutral-300" },
          { label: t("closed"), swatch: "border-line bg-background" },
        ]}
      />
      <TimeGrid
        label={label}
        hours={hours}
        testId="calendar-column"
        arrows
        columns={columns.map((column) => ({
          key: column.key,
          title: column.title,
          current: column.key === current,
          open: column.open,
          off: column.off,
          children: (
            <>
              {column.taken.map((b) => (
                <p
                  key={b.start}
                  data-testid="taken"
                  className="absolute inset-x-1 grid place-items-center overflow-hidden rounded-md bg-neutral-300 text-xs text-neutral-700"
                  style={place(b, hours)}
                >
                  {t("taken")}
                </p>
              ))}
              {column.free.map(({ minute, start }, i) => (
                <Link
                  key={minute}
                  href={hrefFor(column, start)}
                  prefetch={false}
                  data-testid="slot"
                  data-first={i === 0 ? "" : undefined}
                  className="absolute inset-x-1 p-px"
                  style={place({ start: minute, end: minute + 15 }, hours)}
                >
                  <span className="grid h-full place-items-center rounded-md border border-line-strong bg-surface text-sm text-gold-light tabular-nums hover:bg-gold hover:text-ink">
                    {formatShopTime(start, locale, timeZone)}
                  </span>
                  <span className="sr-only">, {column.name}</span>
                </Link>
              ))}
            </>
          ),
        }))}
      />
    </div>
  );
}
