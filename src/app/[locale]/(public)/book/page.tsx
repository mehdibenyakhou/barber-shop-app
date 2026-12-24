import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BookingCalendar } from "@/components/booking/calendar";
import { BookingStepper } from "@/components/booking/steps";
import { GuestForm } from "@/components/booking/guest-form";
import { BookingSummary } from "@/components/booking/summary";
import { BarberPortrait } from "@/components/home/barber-portrait";
import { Photo } from "@/components/ui/photo";
import { SubmitButton } from "@/components/ui/submit-button";
import { bookAction } from "@/features/booking/actions";
import { loadBookingCatalogue, loadDaySlots, loadOpenWeekdays, loadOwnBooking, nextDays } from "@/features/booking/queries";
import { isoWeekday } from "@/features/booking/slots";
import { serviceKind } from "@/features/catalogue/presentation";
import { serviceName } from "@/features/catalogue/schemas";
import { loadHomeData } from "@/features/home/content";
import { servicePhotos } from "@/features/home/photos";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { formatShopDateTime, formatShopTime, parseShopDateTime, toZonedParts } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Search = { service?: string; barber?: string; day?: string; time?: string; error?: string; reschedule?: string };

/** Shop-time hours at which the afternoon and the evening start. */
const DAY_PARTS = [
  { key: "morning", until: 12 },
  { key: "afternoon", until: 18 },
  { key: "evening", until: 24 },
] as const;

async function BookingSteps({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  await connection(); // "now" and free slots are per request
  const [t, tHome, tServices] = await Promise.all([getTranslations("Booking"), getTranslations("Home"), getTranslations("Services")]);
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

  const minutes = (count: number) => t("minutes", { count });
  /** One price, or the lowest one when it depends on the barber who will be free. */
  const priceLabel = (serviceId: string, fallback: number, barberIds: string[]) => {
    const all = barberIds.map((id) => priceFor(serviceId, id, fallback));
    const lowest = all.length ? Math.min(...all) : fallback;
    return all.some((p) => p !== lowest) ? t("from", { price: money(lowest) }) : money(lowest);
  };
  const allBarbers = barbers.map((b) => b.id);
  const chosenBarbers = barberChoice && barberChoice !== "any" ? [barberChoice] : allBarbers;

  // Step 1: service
  if (!service) {
    const { photos } = await loadHomeData();
    return (
      <>
        <BookingStepper current="service" links={{}} />
        <section className="flex flex-col gap-6" aria-labelledby="step-title">
          <h2 id="step-title" className="section-title">
            {t("step1")}
          </h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {services.map((s) => {
              const kind = serviceKind(s);
              return (
                <li key={s.id}>
                  <Link
                    href={href({ service: s.id, barber: barberChoice })}
                    className="choice-card group flex h-full gap-4 overflow-hidden p-0! sm:gap-6"
                    data-testid="choose-service"
                  >
                    <Photo src={photos[`service-${s.id}`] ?? servicePhotos[kind]} alt="" sizes="(min-width: 640px) 11rem, 7rem" className="w-24 shrink-0 sm:w-44" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-5 pe-5">
                      <span className="section-title">{serviceName(s, locale)}</span>
                      <span className="hidden text-sm text-neutral-600 sm:block">{tServices(kind)}</span>
                      <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-4 pt-2">
                        <span className="text-sm text-neutral-600">{minutes(s.duration_minutes)}</span>
                        <span className="text-gold tabular-nums">{priceLabel(s.id, s.price_amount, chosenBarbers)}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </>
    );
  }

  const serviceLabel = serviceName(service, locale);
  const price = priceLabel(service.id, service.price_amount, chosenBarbers);

  // Step 2: barber
  if (!barberChoice) {
    const { barbers: profiles, photos } = await loadHomeData();
    return (
      <>
        <BookingStepper current="barber" links={{ service: "/book" }} />
        <section className="flex flex-col gap-6" aria-labelledby="step-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="step-title" className="section-title">
              {t("step2")}
            </h2>
            <p className="text-neutral-600">{serviceLabel}</p>
          </div>
          <Link
            href={href({ service: service.id, barber: "any" })}
            className="choice-card flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
            data-testid="choose-barber"
          >
            <span>
              <span className="section-title block">{t("anyBarber")}</span>
              <span className="text-sm text-neutral-600">{t("anyBarberHint")}</span>
            </span>
            <span className="text-gold tabular-nums">{price}</span>
          </Link>
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {barbers.map((b) => {
              const profile = profiles.find((p) => p.id === b.id);
              return (
                <li key={b.id}>
                  <Link
                    href={href({ service: service.id, barber: b.id })}
                    className="choice-card group flex h-full flex-col overflow-hidden p-0!"
                    data-testid="choose-barber"
                  >
                    <BarberPortrait src={photos[`barber-${b.id}`]} name={b.display_name} sizes="(min-width: 768px) 20rem, 50vw" className="aspect-square" />
                    <span className="flex flex-1 flex-col gap-1 p-4">
                      <span className="section-title" dir="auto">
                        {b.display_name}
                      </span>
                      <span className="text-sm text-neutral-600">{profile?.specialty[locale] ?? tHome("barberRole")}</span>
                      {profile?.years ? <span className="text-sm text-neutral-600">{tHome("years", { count: profile.years })}</span> : null}
                      <span className="mt-auto pt-2 text-gold tabular-nums">{money(priceFor(service.id, b.id, service.price_amount))}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/book" className="link self-start">
            {t("back")}
          </Link>
        </section>
      </>
    );
  }

  // Steps 3 and 4: day, then time
  const openWeekdays = await loadOpenWeekdays(chosenBarbers);
  const days = nextDays(now, shop.timezone, shop.bookingDaysAhead);
  const asked = days.find((d) => d === search.day);
  const slotsOf = (d: string) => loadDaySlots({ shop, day: d, durationMinutes: service.duration_minutes, barberIds: chosenBarbers, now });
  const openDays = days.filter((d) => openWeekdays.has(isoWeekday(d)));
  let day = asked ?? openDays[0] ?? days[0]!;
  let slots = await slotsOf(day);
  // Nothing left on the first open day (often today, in the evening): start on the next one.
  if (!asked && slots.length === 0 && openDays[1]) {
    day = openDays[1];
    slots = await slotsOf(day);
  }
  const barberName = barberChoice === "any" ? t("anyBarber") : barbers.find((b) => b.id === barberChoice)?.display_name;
  const dayLabel = formatShopDateTime(parseShopDateTime(day, "12:00", shop.timezone), locale, shop.timezone, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const chosen = { service: service.id, barber: barberChoice };
  const links = moving
    ? { date: href({ ...chosen }), time: href({ ...chosen, day }) }
    : { service: "/book", barber: href({ service: service.id }), date: href({ ...chosen }), time: href({ ...chosen, day }) };

  // Step 5 only for a time that is still free: the database has the last word when it is sent.
  const slot = search.time ? slots.find((s) => s.start.toISOString() === search.time) : undefined;
  const error = search.error ?? (search.time && !slot ? "taken" : undefined);
  const picked = slot || asked;

  const summary = (
    <BookingSummary
      price={price}
      rows={[
        { label: t("steps.service"), value: serviceLabel, changeHref: moving ? undefined : links.service },
        { label: t("steps.barber"), value: barberName ?? "", changeHref: moving ? undefined : links.barber },
        ...(picked ? [{ label: t("steps.date"), value: dayLabel, changeHref: slot ? links.date : undefined }] : []),
        ...(slot ? [{ label: t("steps.time"), value: formatShopTime(slot.start, locale, shop.timezone), changeHref: links.time }] : []),
        { label: t("duration"), value: minutes(service.duration_minutes) },
      ]}
    />
  );

  if (slot) {
    const visitor = !moving && !(await getCurrentProfile());
    return (
      <>
        <BookingStepper current="confirm" links={links} />
        <section className="mx-auto flex w-full max-w-xl flex-col gap-6" aria-labelledby="step-title">
          <h2 id="step-title" className="section-title">
            {moving ? t("rescheduleTitle") : t("step5")}
          </h2>
          {summary}
          <form action={bookAction} className="flex flex-col gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="barber" value={barberChoice} />
            <input type="hidden" name="startsAt" value={slot.start.toISOString()} />
            <input type="hidden" name="day" value={day} />
            {moving ? <input type="hidden" name="reschedule" value={moving.id} /> : null}
            <SubmitButton pendingLabel={t("confirming")} testId="confirm-booking">
              {visitor ? t("signInCta") : t("confirmCta")}
            </SubmitButton>
            {moving ? (
              <p className="text-center text-sm text-neutral-500">{t("rescheduleHint")}</p>
            ) : null}
          </form>
          {visitor ? (
            <GuestForm booking={{ locale, serviceId: service.id, barber: barberChoice, startsAt: slot.start.toISOString(), day }} />
          ) : null}
          <Link href={links.time} className="link self-center">
            {t("back")}
          </Link>
        </section>
      </>
    );
  }

  const parts = DAY_PARTS.map(({ key, until }, i) => ({
    key,
    slots: slots.filter((s) => {
      const { hour } = toZonedParts(s.start, shop.timezone);
      return hour < until && hour >= (DAY_PARTS[i - 1]?.until ?? 0);
    }),
  })).filter((part) => part.slots.length > 0);

  return (
    <>
      <BookingStepper current={asked ? "time" : "date"} links={links} />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <section className="flex min-w-0 flex-col gap-6" aria-labelledby="step-title">
          <h2 id="step-title" className="section-title">
            {moving ? t("rescheduleTitle") : t("step3")}
          </h2>
          {error ? (
            <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              {error === "taken"
                ? t("errorTaken")
                : error === "limit"
                  ? t("errorLimit")
                  : error === "changes"
                    ? t("errorChanges")
                    : t("errorUnavailable")}
            </p>
          ) : null}
          <BookingCalendar
            days={days}
            selected={day}
            openWeekdays={openWeekdays}
            timeZone={shop.timezone}
            hrefFor={(d) => href({ ...chosen, day: d })}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="section-title">{t("step4")}</h3>
            <p className="text-neutral-600 first-letter:uppercase">{dayLabel}</p>
          </div>
          {parts.length === 0 ? (
            <p className="card text-neutral-600" data-testid="no-slots">
              {t("noSlots")}
            </p>
          ) : (
            parts.map((part) => (
              <section key={part.key} className="flex flex-col gap-3">
                <h4 className="text-sm text-neutral-500">{t(part.key)}</h4>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                  {part.slots.map((s) => (
                    <li key={s.start.toISOString()}>
                      <Link href={href({ ...chosen, day, time: s.start.toISOString() })} className="chip slot w-full" data-testid="slot">
                        {formatShopTime(s.start, locale, shop.timezone)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          <Link href={moving ? "/my-bookings" : links.barber!} className="link self-start">
            {t("back")}
          </Link>
        </section>
        <aside className="lg:sticky lg:top-28">{summary}</aside>
      </div>
    </>
  );
}

export default async function BookPage({ searchParams }: PageProps<"/[locale]/book">) {
  const t = await getTranslations("Booking");
  return (
    <main className="wrap flex max-w-7xl flex-1 flex-col gap-8 py-10 lg:gap-12 lg:py-16">
      <h1 className="page-title">{t("title")}</h1>
      <Suspense fallback={<BookingSkeleton label={t("loading")} />}>
        <BookingSteps searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}

function BookingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="skeleton h-36" />
      ))}
    </div>
  );
}
