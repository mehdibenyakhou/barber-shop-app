import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { loadBookingCatalogue, loadDaySlots, nextDays } from "@/features/booking/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { staffBookAction } from "@/features/schedule/actions";
import { loadVisibleBarbers } from "@/features/schedule/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { formatShopDateTime, formatShopTime, parseShopDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Search = { service?: string; barber?: string; day?: string; error?: string };

const choice = "rounded-lg border border-neutral-200 p-3 text-start hover:border-neutral-900";

export default async function StaffNewBookingPage({ searchParams }: PageProps<"/[locale]/staff/new">) {
  const search = (await searchParams) as Search;
  await connection(); // free slots depend on "now"
  const t = await getTranslations("Staff");
  const tBooking = await getTranslations("Booking");
  const locale = (await getLocale()) as Locale;
  const profile = (await getCurrentProfile())!; // the layout lets staff only
  const [{ shop, services }, barbers] = await Promise.all([loadBookingCatalogue(), loadVisibleBarbers(profile)]);
  if (barbers.length === 0) return <p className="text-sm text-neutral-600">{t("noBarber")}</p>;

  const service = services.find((s) => s.id === search.service);
  // A barber books in their own column; the owner chooses.
  const barber = barbers.length === 1 ? barbers[0] : barbers.find((b) => b.id === search.barber);
  const href = (params: Search) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    return `/staff/new?${query.toString()}`;
  };

  if (!service) {
    return (
      <main className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
        <h2 className="font-medium">{tBooking("step1")}</h2>
        {services.map((s) => (
          <Link key={s.id} href={href({ service: s.id })} className={choice} data-testid="choose-service" data-id={s.id}>
            {serviceName(s, locale)} · {tBooking("minutes", { count: s.duration_minutes })}
          </Link>
        ))}
      </main>
    );
  }

  if (!barber) {
    return (
      <main className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
        <p className="text-sm text-neutral-600">{serviceName(service, locale)}</p>
        <h2 className="font-medium">{tBooking("step2")}</h2>
        {barbers.map((b) => (
          <Link key={b.id} href={href({ service: service.id, barber: b.id })} className={choice} data-testid="choose-barber">
            {b.display_name}
          </Link>
        ))}
      </main>
    );
  }

  const now = new Date();
  const days = nextDays(now, shop.timezone, 14);
  const day = search.day && days.includes(search.day) ? search.day : days[0]!;
  const slots = await loadDaySlots({ shop, day, durationMinutes: service.duration_minutes, barberIds: [barber.id], now });
  const back = `/${locale}${href({ service: service.id, barber: barber.id, day })}`;
  const errorText = { taken: t("errorTaken"), unavailable: t("errorUnavailable"), form: t("errorForm") }[search.error ?? ""];

  return (
    <main className="flex max-w-xl flex-col gap-4">
      <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
      <p className="text-sm text-neutral-600">
        {serviceName(service, locale)} · {barber.display_name} · {formatMoney({ amount: service.price_amount, currency: shop.currency }, locale)}
      </p>
      {errorText ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {errorText}
        </p>
      ) : null}
      <nav className="flex gap-2 overflow-x-auto pb-2" aria-label={tBooking("chooseDay")}>
        {days.map((d) => (
          <Link
            key={d}
            href={href({ service: service.id, barber: barber.id, day: d })}
            aria-current={d === day ? "date" : undefined}
            data-testid="day"
            data-day={d}
            className={`shrink-0 rounded-full border px-3 py-1 text-sm ${d === day ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
          >
            {formatShopDateTime(parseShopDateTime(d, "12:00", shop.timezone), locale, shop.timezone, { weekday: "short", day: "numeric", month: "short" })}
          </Link>
        ))}
      </nav>
      {slots.length === 0 ? (
        <p className="text-sm text-neutral-600" data-testid="no-slots">
          {tBooking("noSlots")}
        </p>
      ) : (
        <form action={staffBookAction} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="serviceId" value={service.id} />
          <input type="hidden" name="barberId" value={barber.id} />
          <input type="hidden" name="day" value={day} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t("chooseTime")}</legend>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {slots.map((slot, i) => (
                <label key={slot.start.toISOString()} className="flex cursor-pointer items-center justify-center rounded-md border border-neutral-300 py-2 text-sm has-checked:border-neutral-900 has-checked:bg-neutral-900 has-checked:text-white" data-testid="slot">
                  <input type="radio" name="startsAt" value={slot.start.toISOString()} required defaultChecked={i === 0} className="sr-only" />
                  {formatShopTime(slot.start, locale, shop.timezone)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1 text-sm">
            {t("clientName")}
            <input name="clientName" required maxLength={120} className="rounded-md border border-neutral-300 px-3 py-2" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("clientPhone")}
            <input name="clientPhone" type="tel" inputMode="tel" dir="ltr" className="rounded-md border border-neutral-300 px-3 py-2" />
          </label>
          <button type="submit" className="rounded-full bg-neutral-900 px-6 py-3 text-white">
            {t("save")}
          </button>
        </form>
      )}
    </main>
  );
}
