import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AccountShell } from "@/components/account/account-shell";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { signOutAction } from "@/features/auth/actions";
import { cancelBookingAction } from "@/features/booking/actions";
import { loadBookingCatalogue, loadMyBookings } from "@/features/booking/queries";
import { PhoneNotice } from "@/features/phone/components/phone-notice";
import { phoneToConfirm } from "@/features/phone/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { loadOwnCard } from "@/features/loyalty/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatShopDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { isPhoneAuthEmail } from "@/lib/auth/identifier";
import { createClient } from "@/lib/supabase/server";

type Search = { done?: string; error?: string };

async function Bookings({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  await connection(); // what can still be changed depends on "now"
  const [t, tLoyalty, tAuth, tLanguage] = await Promise.all([
    getTranslations("MyBookings"),
    getTranslations("Loyalty"),
    getTranslations("Auth"),
    getTranslations("LanguageSwitcher"),
  ]);
  const locale = (await getLocale()) as Locale;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/my-bookings`)}`);

  const [{ shop, services, barbers }, bookings, { data: profile }, unconfirmed] = await Promise.all([
    loadBookingCatalogue(),
    loadMyBookings(userId),
    supabase.from("profiles").select("full_name, phone").eq("id", userId).single(),
    phoneToConfirm(userId),
  ]);
  const card = await loadOwnCard(userId);
  // Phone-only accounts carry an internal address, which is not theirs to see.
  const authEmail = claims.claims.email;
  const email = authEmail && !isPhoneAuthEmail(authEmail) ? authEmail : null;
  const now = new Date().getTime();
  const cutoffMs = shop.cancelCutoffMinutes * 60_000;
  const upcoming = bookings.filter((b) => b.status === "booked" && new Date(b.starts_at).getTime() > now).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));
  const cutoffLabel =
    shop.cancelCutoffMinutes % 60 === 0
      ? t("hours", { count: shop.cancelCutoffMinutes / 60 })
      : t("minutesShort", { count: shop.cancelCutoffMinutes });

  const details = (b: (typeof bookings)[number]) =>
    [b.services ? serviceName(b.services, locale) : "", b.barbers?.display_name, formatMoney({ amount: b.price_amount, currency: shop.currency }, locale)]
      .filter(Boolean)
      .join(", ");
  const canRebook = (b: (typeof bookings)[number]) =>
    services.some((s) => s.id === b.service_id) && barbers.some((x) => x.id === b.barber_id);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="page-title" dir="auto">
            {t("welcome", { name: profile?.full_name ?? "" })}
          </h1>
          <p className="text-neutral-600">{t("nextVisit", { count: upcoming.length })}</p>
        </div>
        <Link href="/book" className="btn btn-primary btn-lg">
          {t("book")}
        </Link>
      </div>

      {search.done ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-900">
          {search.done === "cancelled" ? t("cancelled") : t("rescheduled")}
        </p>
      ) : null}
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {search.error === "too_late" ? t("errorTooLate") : t("errorFailed")}
        </p>
      ) : null}

      <div className="grid items-start gap-10 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-12">
          <section className="flex flex-col gap-4" aria-labelledby="upcoming">
            <h2 id="upcoming" className="section-title">
              {t("upcoming")}
            </h2>
            {upcoming.length === 0 ? <p className="card text-neutral-600">{t("none")}</p> : null}
            {upcoming.map((b) => {
              const at = new Date(b.starts_at);
              const canChange = at.getTime() - cutoffMs >= now;
              const part = (options: Intl.DateTimeFormatOptions) => formatShopDateTime(at, locale, shop.timezone, options);
              return (
                <article key={b.id} className="card flex flex-col gap-5 sm:flex-row sm:gap-8" data-testid="upcoming-booking">
                  <p className="flex items-baseline gap-3 sm:w-28 sm:flex-col sm:gap-0 sm:border-e sm:border-line">
                    <span className="display text-5xl leading-none text-gold tabular-nums">{part({ day: "numeric" })}</span>
                    <span className="text-neutral-600 sm:mt-2">{part({ month: "long" })}</span>
                  </p>
                  <div className="flex min-w-0 flex-1 flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <h3 className="section-title first-letter:uppercase">{part({ weekday: "long", hour: "2-digit", minute: "2-digit" })}</h3>
                      <p className="text-neutral-600">{details(b)}</p>
                    </div>
                    {canChange ? (
                      <div className="flex flex-wrap items-start gap-3">
                        <Link href={`/book?reschedule=${b.id}`} className="btn btn-secondary btn-sm" data-testid="reschedule">
                          {t("reschedule")}
                        </Link>
                        {/* A cancelled booking cannot be restored: ask before sending. One panel open at a time. */}
                        <details name="cancel-booking" className="open:basis-full">
                          <summary className="btn btn-ghost btn-sm" data-testid="cancel">
                            {t("cancel")}
                          </summary>
                          <form action={cancelBookingAction} className="mt-3 flex flex-col items-start gap-3 border-t border-line pt-3">
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={b.id} />
                            <p className="text-sm text-neutral-600">{t("cancelWarning")}</p>
                            <button type="submit" className="btn btn-danger btn-sm" data-testid="cancel-confirm">
                              {t("cancelConfirm")}
                            </button>
                          </form>
                        </details>
                      </div>
                    ) : (
                      <p className="text-sm text-neutral-500">{t("tooLateHint", { hours: cutoffLabel })}</p>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          {past.length > 0 ? (
            <section className="flex flex-col gap-4" aria-labelledby="past">
              <h2 id="past" className="section-title">
                {t("past")}
              </h2>
              <ul className="border-b border-line">
                {past.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line py-4" data-testid="past-booking">
                    <div className="min-w-0">
                      <p className="first-letter:uppercase">
                        {formatShopDateTime(new Date(b.starts_at), locale, shop.timezone, { dateStyle: "long", timeStyle: "short" })}
                      </p>
                      <p className="text-sm text-neutral-500">{details(b)}</p>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className={b.status === "done" ? "text-gold-light" : "text-neutral-500"}>{t(`status.${b.status}`)}</span>
                      {canRebook(b) ? (
                        <Link href={`/book?service=${b.service_id}&barber=${b.barber_id}`} className="link">
                          {t("rebook")}
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-6">
          {unconfirmed ? <PhoneNotice phone={unconfirmed} /> : null}
          {card?.rules.enabled && !unconfirmed ? (
            <section className="stamp-card flex flex-col gap-4 rounded-xl p-6" aria-labelledby="loyalty">
              <div className="flex items-baseline justify-between gap-4">
                <h2 id="loyalty" className="section-title">
                  {tLoyalty("title")}
                </h2>
                <p className="section-title text-gold tabular-nums" dir="ltr">
                  {card.progress.stamps}/{card.progress.required}
                </p>
              </div>
              <div
                role="progressbar"
                aria-labelledby="loyalty"
                aria-valuenow={card.progress.stamps}
                aria-valuemin={0}
                aria-valuemax={card.progress.required}
                className="flex gap-1"
              >
                {Array.from({ length: card.progress.required }, (_, i) => (
                  <span key={i} className={`h-1 flex-1 ${i < card.progress.stamps ? "bg-gold" : "bg-neutral-300"}`} />
                ))}
              </div>
              <p className="text-sm text-neutral-600">
                {card.progress.full ? tLoyalty("full") : tLoyalty("missing", { count: card.progress.missing })}
              </p>
              <Link href="/loyalty" className="link self-start text-sm">
                {t("openCard")}
              </Link>
            </section>
          ) : null}

          <section className="card" aria-labelledby="profile">
            <h2 id="profile" className="section-title mb-4">
              {t("profile")}
            </h2>
            <dl className="flex flex-col">
              {[
                [t("name"), profile?.full_name],
                [t("phone"), profile?.phone],
                [t("email"), email],
              ].map(([label, value]) =>
                value ? (
                  <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line py-3">
                    <dt className="text-sm text-neutral-500">{label}</dt>
                    <dd className="min-w-0 break-words">
                      <bdi>{value}</bdi>
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
            <p className="mt-2 text-sm text-neutral-500">{t("profileHint")}</p>
          </section>

          <section className="card flex flex-col gap-4" aria-labelledby="settings">
            <h2 id="settings" className="section-title">
              {t("settings")}
            </h2>
            <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
              <span className="text-sm text-neutral-500">{tLanguage("label")}</span>
              <LanguageSwitcher />
            </div>
            <form action={signOutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="btn btn-ghost w-full">
                {tAuth("signOut")}
              </button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}

export default async function MyBookingsPage({ searchParams }: PageProps<"/[locale]/my-bookings">) {
  const tBooking = await getTranslations("Booking");
  return (
    <AccountShell>
      <Suspense
        fallback={
          <div role="status" aria-label={tBooking("loading")} className="flex flex-col gap-6">
            <div className="skeleton h-16 max-w-lg" />
            <div className="skeleton h-44" />
            <div className="skeleton h-44" />
          </div>
        }
      >
        <Bookings searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </AccountShell>
  );
}
