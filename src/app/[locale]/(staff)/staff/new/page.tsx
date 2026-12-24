import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { loadBookingCatalogue, loadDaySlots, nextDays } from "@/features/booking/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { loadClient, searchClients } from "@/features/clients/queries";
import { bookForClientAction, staffBookAction } from "@/features/schedule/actions";
import { loadVisibleBarbers } from "@/features/schedule/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireStaff } from "@/lib/auth/session";
import { formatShopDateTime, formatShopTime, parseShopDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Search = { q?: string; client?: string; service?: string; barber?: string; day?: string; time?: string; error?: string };

const choice = "choice-card";

export default async function StaffNewBookingPage({ searchParams }: PageProps<"/[locale]/staff/new">) {
  const search = (await searchParams) as Search;
  await connection(); // free slots depend on "now"
  const t = await getTranslations("Staff");
  const tBooking = await getTranslations("Booking");
  const locale = (await getLocale()) as Locale;
  const profile = await requireStaff();
  const [{ shop, services }, barbers] = await Promise.all([loadBookingCatalogue(), loadVisibleBarbers(profile)]);
  if (barbers.length === 0) return <p className="text-sm text-neutral-600">{t("noBarber")}</p>;

  // Chosen on the schedule by tapping a free time: kept through the steps.
  const picked = { barber: search.barber, day: search.day, time: search.time };
  const withPicked = (params: Search) =>
    `/staff/new?${new URLSearchParams(Object.entries({ ...picked, ...params }).filter(([, v]) => v) as [string, string][])}`;

  // A barber books for clients with an account; the owner may also type a name and a number.
  const clientId = z.guid().safeParse(search.client).data;
  const file = clientId ? await loadClient(clientId) : null;
  const client = file?.hasAccount ? file : undefined;
  if (!client && profile.role !== "owner") {
    const tClients = await getTranslations("Clients");
    const q = typeof search.q === "string" ? search.q.trim().slice(0, 60) : "";
    const found = q ? await searchClients(q, { withAccount: true }) : [];
    return (
      <main className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
        <h2 className="section-title">{t("chooseClient")}</h2>
        <form action={`/${locale}/staff/new`} className="flex gap-2" role="search">
          {Object.entries(picked).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
          <input
            name="q"
            type="search"
            required
            defaultValue={q}
            aria-label={tClients("searchPlaceholder")}
            placeholder={tClients("searchPlaceholder")}
            className="min-w-0 flex-1 rounded-md border border-neutral-300 px-3 py-2"
          />
          <button type="submit" className="btn btn-primary">
            {tClients("search")}
          </button>
        </form>
        {q ? <p className="text-sm text-neutral-600">{tClients("results", { count: found.length })}</p> : null}
        {found.map((c) => (
          <Link key={c.id} href={withPicked({ client: c.id })} className={choice} data-testid="choose-client">
            {c.fullName}
            {c.phone ? (
              <>
                {" · "}
                <bdi dir="ltr">{c.phone}</bdi>
              </>
            ) : null}
          </Link>
        ))}
        <p className="text-sm text-neutral-500">{t("chooseClientHint")}</p>
      </main>
    );
  }
  const clientLine = client ? (
    <p className="text-sm" data-testid="booking-client">
      {client.fullName} ·{" "}
      <Link href={withPicked({})} className="link">
        {t("changeClient")}
      </Link>
    </p>
  ) : null;

  const service = services.find((s) => s.id === search.service);
  // A barber books in their own column; the owner chooses.
  const barber = barbers.length === 1 ? barbers[0] : barbers.find((b) => b.id === search.barber);
  const href = (params: Search) => {
    const query = new URLSearchParams(Object.entries({ client: client?.id, ...params }).filter(([, v]) => v) as [string, string][]);
    return `/staff/new?${query.toString()}`;
  };

  if (!service) {
    return (
      <main className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
        {clientLine}
        <h2 className="section-title">{tBooking("step1")}</h2>
        {services.map((s) => (
          <Link key={s.id} href={withPicked({ client: client?.id, service: s.id })} className={choice} data-testid="choose-service" data-id={s.id}>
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
        {clientLine}
        <p className="text-sm text-neutral-600">{serviceName(service, locale)}</p>
        <h2 className="section-title">{tBooking("step2")}</h2>
        {barbers.map((b) => (
          <Link key={b.id} href={withPicked({ client: client?.id, service: service.id, barber: b.id })} className={choice} data-testid="choose-barber">
            {b.display_name}
          </Link>
        ))}
      </main>
    );
  }

  const now = new Date();
  const days = nextDays(now, shop.timezone, shop.bookingDaysAhead);
  const day = search.day && days.includes(search.day) ? search.day : days[0]!;
  const slots = await loadDaySlots({ shop, day, durationMinutes: service.duration_minutes, barberIds: [barber.id], now });
  const back = `/${locale}${href({ service: service.id, barber: barber.id, day })}`;
  const pickedSlot = slots.findIndex((s) => s.start.toISOString() === search.time);
  const error = search.error ?? (search.time && pickedSlot < 0 ? "unavailable" : "");
  const errorText = { taken: t("errorTaken"), unavailable: t("errorUnavailable"), form: t("errorForm") }[error];

  return (
    <main className="flex max-w-xl flex-col gap-4">
      <h1 className="text-xl font-semibold">{t("newBooking")}</h1>
      {clientLine}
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
            className={`chip shrink-0 ${d === day ? "chip-active" : ""}`}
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
        <form action={client ? bookForClientAction : staffBookAction} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="serviceId" value={service.id} />
          <input type="hidden" name="barberId" value={barber.id} />
          <input type="hidden" name="day" value={day} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t("chooseTime")}</legend>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {slots.map((slot, i) => (
                <label key={slot.start.toISOString()} className="chip slot py-2" data-testid="slot">
                  <input type="radio" name="startsAt" value={slot.start.toISOString()} required defaultChecked={i === Math.max(pickedSlot, 0)} className="sr-only" />
                  {formatShopTime(slot.start, locale, shop.timezone)}
                </label>
              ))}
            </div>
          </fieldset>
          {client ? (
            <input type="hidden" name="clientId" value={client.id} />
          ) : (
            <>
              <label className="flex flex-col gap-1 text-sm">
                {t("clientName")}
                <input name="clientName" required maxLength={120} className="rounded-md border border-neutral-300 px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {t("clientPhone")}
                <input name="clientPhone" type="tel" inputMode="tel" dir="ltr" className="rounded-md border border-neutral-300 px-3 py-2" />
              </label>
            </>
          )}
          <button type="submit" className="btn btn-primary btn-lg">
            {t("save")}
          </button>
        </form>
      )}
    </main>
  );
}
