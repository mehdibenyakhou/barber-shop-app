import { getLocale, getTranslations } from "next-intl/server";
import { isoWeekday } from "@/features/booking/slots";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { addDays, formatShopDateTime, parseShopDateTime, weekStart } from "@/lib/dates";

type Props = {
  /** Bookable days, in order. */
  days: string[];
  selected: string;
  /** ISO weekdays on which the chosen barbers work. */
  openWeekdays: ReadonlySet<number>;
  timeZone: string;
  hrefFor: (day: string) => string;
};

/** The bookable days as whole weeks; days outside the booking window stay blank. */
export async function BookingCalendar({ days, selected, openWeekdays, timeZone, hrefFor }: Props) {
  const t = await getTranslations("Booking");
  const locale = (await getLocale()) as Locale;
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    formatShopDateTime(parseShopDateTime(day, "12:00", timeZone), locale, timeZone, options);

  const first = weekStart(days[0]!);
  const last = days.at(-1)!;
  const cells: string[] = [];
  for (let day = first; day <= last || cells.length % 7 !== 0; day = addDays(day, 1)) cells.push(day);
  const bookable = new Set(days);

  return (
    <nav aria-label={t("chooseDay")} className="card">
      <p className="section-title mb-5 first-letter:uppercase">{format(selected, { month: "long", year: "numeric" })}</p>
      <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
        {cells.slice(0, 7).map((day) => (
          <span key={day} aria-hidden className="pb-2 text-xs text-neutral-500 sm:text-sm">
            {format(day, { weekday: "short" })}
          </span>
        ))}
        {cells.map((day) => {
          const number = Number(day.slice(8));
          if (!bookable.has(day)) {
            return (
              <span key={day} aria-hidden className="grid aspect-square max-h-16 w-full place-items-center text-neutral-400/50 tabular-nums">
                {number}
              </span>
            );
          }
          const closed = !openWeekdays.has(isoWeekday(day));
          const active = day === selected;
          return (
            <Link
              key={day}
              href={hrefFor(day)}
              scroll={false}
              aria-current={active ? "date" : undefined}
              aria-label={`${format(day, { weekday: "long", day: "numeric", month: "long" })}${closed ? `, ${t("closedDay")}` : ""}`}
              data-testid="day"
              data-day={day}
              className={`grid aspect-square max-h-16 w-full place-items-center rounded-button border text-lg tabular-nums transition-colors ${
                active
                  ? "border-gold bg-gold font-semibold text-ink"
                  : closed
                    ? "border-transparent text-neutral-500 line-through hover:border-neutral-400"
                    : "border-line hover:border-gold hover:text-gold-light"
              }`}
            >
              {number}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
