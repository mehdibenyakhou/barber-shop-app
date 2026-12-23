import { getTranslations } from "next-intl/server";
import { formatMinutes, type DayHours } from "@/features/home/hours";

/** The week, one line per day. */
export async function OpeningHours({ hours }: { hours: DayHours[] }) {
  const t = await getTranslations("Footer");
  const tDay = await getTranslations("Weekdays");
  return (
    <dl className="flex flex-col gap-2 text-neutral-600" data-testid="opening-hours">
      {hours.map(({ weekday, periods }) => (
        <div key={weekday} className="flex justify-between gap-6">
          <dt>{tDay(String(weekday) as "1")}</dt>
          <dd className="text-end tabular-nums">
            {periods.length === 0
              ? t("closed")
              : periods.map((p) => (
                  <span key={p.start} dir="ltr" className="block">
                    {formatMinutes(p.start)} – {formatMinutes(p.end)}
                  </span>
                ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
