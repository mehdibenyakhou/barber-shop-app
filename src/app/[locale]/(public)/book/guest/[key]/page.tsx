import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SaveLink } from "@/components/booking/save-link";
import { cancelGuestAction } from "@/features/booking/guest-actions";
import { loadGuestAppointment } from "@/features/booking/guest";
import { serviceName } from "@/features/catalogue/schemas";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatShopDateTime, formatShopTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

// Whoever has the address can cancel: keep it out of search engines and of other sites' logs.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = PageProps<"/[locale]/book/guest/[key]">;

async function GuestAppointment({ params, searchParams }: Props) {
  const [{ key }, search, t, tBooking, tMine, locale] = await Promise.all([
    params,
    searchParams,
    getTranslations("Guest"),
    getTranslations("Booking"),
    getTranslations("MyBookings"),
    getLocale() as Promise<Locale>,
  ]);
  const visit = await loadGuestAppointment(key);
  if (!visit) return <p>{tBooking("notFound")}</p>;
  const at = new Date(visit.starts_at);
  const service = { name_fr: visit.service_name_fr, name_ar: visit.service_name_ar, name_en: visit.service_name_en };
  const minutes = visit.cancel_cutoff_minutes;
  const cutoff = minutes % 60 === 0 ? tMine("hours", { count: minutes / 60 }) : tMine("minutesShort", { count: minutes });

  return (
    <div className="flex flex-col items-center gap-8 text-center" data-testid="guest-appointment">
      <h1 className="page-title">{visit.status === "booked" ? t("booked") : tMine(`status.${visit.status}`)}</h1>
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {search.error === "too_late" ? tMine("errorTooLate") : tMine("errorFailed")}
        </p>
      ) : null}
      <div className="card flex w-full flex-col gap-2">
        <p className="section-title first-letter:uppercase">
          {formatShopDateTime(at, locale, visit.timezone, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <p className="display text-5xl text-gold tabular-nums">{formatShopTime(at, locale, visit.timezone)}</p>
        <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
          {[
            [tBooking("steps.service"), serviceName(service, locale)],
            [tBooking("steps.barber"), visit.barber_name],
            [tBooking("price"), formatMoney({ amount: visit.price_amount, currency: visit.currency }, locale)],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1">
              <dt className="text-neutral-500">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {visit.status === "booked" ? (
        <>
          <p className="max-w-md text-neutral-600">{t("call")}</p>
          <div className="flex w-full flex-col items-center gap-3">
            <p className="max-w-md font-medium">{t("saveHint")}</p>
            <SaveLink />
          </div>
          {visit.can_cancel ? (
            // A cancelled visit cannot be restored: ask before sending.
            <details>
              <summary className="btn btn-ghost">{tMine("cancel")}</summary>
              <form action={cancelGuestAction} className="mt-3 flex flex-col items-center gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="key" value={key} />
                <p className="text-sm text-neutral-600">{tMine("cancelWarning")}</p>
                <button type="submit" className="btn btn-danger">
                  {tMine("cancelConfirm")}
                </button>
              </form>
            </details>
          ) : (
            <p className="text-sm text-neutral-600">{tMine("tooLateHint", { hours: cutoff })}</p>
          )}
        </>
      ) : null}
    </div>
  );
}

export default async function GuestAppointmentPage(props: Props) {
  const t = await getTranslations("Booking");
  return (
    <main className="wrap flex max-w-2xl flex-1 flex-col justify-center gap-10 py-16">
      <Suspense fallback={<div role="status" aria-label={t("loading")} className="skeleton h-96" />}>
        <GuestAppointment {...props} />
      </Suspense>
      <Link href="/" className="btn btn-ghost self-center">
        {t("home")}
      </Link>
    </main>
  );
}
