import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { cancelBookingAction } from "@/features/booking/actions";
import { loadBookingCatalogue, loadMyBookings } from "@/features/booking/queries";
import { PhoneNotice } from "@/features/phone/components/phone-notice";
import { phoneToConfirm } from "@/features/phone/queries";
import { serviceName } from "@/features/catalogue/schemas";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatShopDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

type Search = { done?: string; error?: string };

async function Bookings({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  await connection(); // what can still be changed depends on "now"
  const t = await getTranslations("MyBookings");
  const locale = (await getLocale()) as Locale;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/my-bookings`)}`);

  const [{ shop }, bookings, unconfirmed] = await Promise.all([loadBookingCatalogue(), loadMyBookings(userId), phoneToConfirm(userId)]);
  const now = new Date().getTime();
  const cutoffMs = shop.cancelCutoffMinutes * 60_000;
  const upcoming = bookings.filter((b) => b.status === "booked" && new Date(b.starts_at).getTime() > now).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));
  const cutoffLabel =
    shop.cancelCutoffMinutes % 60 === 0
      ? t("hours", { count: shop.cancelCutoffMinutes / 60 })
      : t("minutesShort", { count: shop.cancelCutoffMinutes });

  const describe = (b: (typeof bookings)[number]) => (
    <>
      <p className="font-medium">{formatShopDateTime(new Date(b.starts_at), locale, shop.timezone)}</p>
      <p className="text-sm text-neutral-600">
        {b.services ? serviceName(b.services, locale) : ""} · {b.barbers?.display_name} ·{" "}
        {formatMoney({ amount: b.price_amount, currency: shop.currency }, locale)}
      </p>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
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

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t("upcoming")}</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-neutral-600">
            {t("none")}{" "}
            <Link href="/book" className="link">
              {t("book")}
            </Link>
          </p>
        ) : null}
        {upcoming.map((b) => {
          const canChange = new Date(b.starts_at).getTime() - cutoffMs >= now;
          return (
            <article key={b.id} className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-3" data-testid="upcoming-booking">
              {describe(b)}
              {canChange ? (
                <div className="flex flex-wrap items-start gap-3">
                  <Link
                    href={`/book?reschedule=${b.id}`}
                    className="rounded-md border border-neutral-300 px-3 py-1 text-sm"
                    data-testid="reschedule"
                  >
                    {t("reschedule")}
                  </Link>
                  {/* A cancelled booking cannot be restored: ask before sending. One panel open at a time. */}
                  <details name="cancel-booking" className="open:basis-full">
                    <summary className="btn btn-ghost btn-sm" data-testid="cancel">
                      {t("cancel")}
                    </summary>
                    <form action={cancelBookingAction} className="mt-2 flex flex-col items-start gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={b.id} />
                      <p className="text-xs text-neutral-600">{t("cancelWarning")}</p>
                      <button type="submit" className="btn btn-danger btn-sm" data-testid="cancel-confirm">
                        {t("cancelConfirm")}
                      </button>
                    </form>
                  </details>
                </div>
              ) : (
                <p className="text-xs text-neutral-500">{t("tooLateHint", { hours: cutoffLabel })}</p>
              )}
            </article>
          );
        })}
      </section>

      {past.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{t("past")}</h2>
          {past.map((b) => (
            <article key={b.id} className="flex flex-col gap-1 rounded-lg border border-neutral-100 p-3 text-neutral-500" data-testid="past-booking">
              {describe(b)}
              <p className="text-xs">{t(`status.${b.status}`)}</p>
            </article>
          ))}
        </section>
      ) : null}

      {unconfirmed ? <PhoneNotice phone={unconfirmed} /> : null}
    </div>
  );
}

export default async function MyBookingsPage({ searchParams }: PageProps<"/[locale]/my-bookings">) {
  const t = await getTranslations("MyBookings");
  const tBooking = await getTranslations("Booking");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<p className="text-sm text-neutral-500">{tBooking("loading")}</p>}>
        <Bookings searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </main>
  );
}
