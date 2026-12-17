import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { bookAction } from "@/features/booking/actions";
import { loadBookingCatalogue, loadDaySlots, loadOwnBooking, nextDays } from "@/features/booking/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatShopDateTime, formatShopTime, parseShopDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Search = { service?: string; barber?: string; day?: string; error?: string; reschedule?: string };

const stepClass = "rounded-lg border border-neutral-200 p-3 text-start hover:border-neutral-900";

async function BookingSteps({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  await connection(); // "now" and free slots are per request
  const t = await getTranslations("Booking");
  const locale = (await getLocale()) as Locale;
  const { shop, services, barbers, prices } = await loadBookingCatalogue();
  const now = new Date();

  // Moving an existing appointment: same service and barber, only the time changes.
  const moving = search.reschedule ? await loadOwnBooking(search.reschedule) : undefined;
  if (search.reschedule && !moving) return <p>{t("notFound")}</p>;

  const service = services.find((s) => s.id === (moving?.service_id ?? search.service));
  const barberId = moving?.barber_id ?? search.barber;
  const barberChoice = barberId === "any" ? "any" : barbers.find((b) => b.id === barberId)?.id;
  const money = (amount: number) => formatMoney({ amount, currency: shop.currency }, locale);
  const priceFor = (serviceId: string, barberId: string, fallback: number) =>
    prices.find((p) => p.service_id === serviceId && p.barber_id === barberId)?.price_amount ?? fallback;
  const href = (params: Search) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    if (moving) query.set("reschedule", moving.id);
    return `/book?${query.toString()}`;
  };

  // Step 1: service
  if (!service) {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t("step1")}</h2>
        {services.map((s) => (
          <Link key={s.id} href={href({ service: s.id })} className={stepClass} data-testid="choose-service">
            <span className="font-medium">{serviceName(s, locale)}</span>
            <span className="block text-sm text-neutral-600">
              {t("minutes", { count: s.duration_minutes })} · {money(s.price_amount)}
            </span>
          </Link>
        ))}
      </section>
    );
  }

  // Step 2: barber
  if (!barberChoice) {
    return (
      <section className="flex flex-col gap-3">
        <p className="text-sm text-neutral-600">{serviceName(service, locale)}</p>
        <h2 className="text-lg font-medium">{t("step2")}</h2>
        <Link href={href({ service: service.id, barber: "any" })} className={stepClass} data-testid="choose-barber">
          <span className="font-medium">{t("anyBarber")}</span>
        </Link>
        {barbers.map((b) => (
          <Link key={b.id} href={href({ service: service.id, barber: b.id })} className={stepClass} data-testid="choose-barber">
            <span className="font-medium">{b.display_name}</span>
            <span className="block text-sm text-neutral-600">{money(priceFor(service.id, b.id, service.price_amount))}</span>
          </Link>
        ))}
        <Link href="/book" className="text-sm underline">
          {t("back")}
        </Link>
      </section>
    );
  }

  // Step 3: day and time
  const days = nextDays(now, shop.timezone, 14);
  const day = search.day && days.includes(search.day) ? search.day : days[0]!;
  const barberIds = barberChoice === "any" ? barbers.map((b) => b.id) : [barberChoice];
  const slots = await loadDaySlots({ shop, day, durationMinutes: service.duration_minutes, barberIds, now });
  const barberName = barberChoice === "any" ? t("anyBarber") : barbers.find((b) => b.id === barberChoice)?.display_name;
  const dayLabel = (d: string) =>
    formatShopDateTime(parseShopDateTime(d, "12:00", shop.timezone), locale, shop.timezone, { weekday: "short", day: "numeric", month: "short" });

  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-neutral-600">
        {serviceName(service, locale)} · {barberName}
      </p>
      <h2 className="text-lg font-medium">{moving ? t("rescheduleTitle") : t("step3")}</h2>
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {search.error === "taken" ? t("errorTaken") : t("errorUnavailable")}
        </p>
      ) : null}
      <nav className="flex gap-2 overflow-x-auto pb-2" aria-label={t("chooseDay")}>
        {days.map((d) => (
          <Link
            key={d}
            href={href({ service: service.id, barber: barberChoice, day: d })}
            aria-current={d === day ? "date" : undefined}
            data-testid="day"
            data-day={d}
            className={`shrink-0 rounded-full border px-3 py-1 text-sm ${d === day ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
          >
            {dayLabel(d)}
          </Link>
        ))}
      </nav>
      {slots.length === 0 ? (
        <p className="text-sm text-neutral-600" data-testid="no-slots">{t("noSlots")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {slots.map((slot) => (
            <li key={slot.start.toISOString()}>
              <form action={bookAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="serviceId" value={service.id} />
                <input type="hidden" name="barber" value={barberChoice} />
                <input type="hidden" name="startsAt" value={slot.start.toISOString()} />
                <input type="hidden" name="day" value={day} />
                {moving ? <input type="hidden" name="reschedule" value={moving.id} /> : null}
                <button type="submit" className="w-full rounded-md border border-neutral-300 py-2 text-sm hover:border-neutral-900" data-testid="slot">
                  {formatShopTime(slot.start, locale, shop.timezone)}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-neutral-500">{moving ? t("rescheduleHint") : t("tapToConfirm")}</p>
      <Link href={moving ? "/my-bookings" : href({ service: service.id })} className="text-sm underline">
        {t("back")}
      </Link>
    </section>
  );
}

export default async function BookPage({ searchParams }: PageProps<"/[locale]/book">) {
  const t = await getTranslations("Booking");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<p className="text-sm text-neutral-500">{t("loading")}</p>}>
        <BookingSteps searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}
