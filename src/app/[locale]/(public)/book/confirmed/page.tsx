import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { serviceName } from "@/features/catalogue/schemas";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop } from "@/lib/auth/session";
import { formatShopDateTime, formatShopTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

async function Confirmation({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const t = await getTranslations("Booking");
  const locale = (await getLocale()) as Locale;
  const supabase = await createClient();
  const { data } = id
    ? await supabase
        .from("appointments")
        .select("shop_id, starts_at, price_amount, services(name_fr, name_ar, name_en), barbers(display_name)")
        .eq("id", id)
        .maybeSingle()
    : { data: null };
  if (!data || !data.services || !data.barbers) return <p>{t("notFound")}</p>;
  const shop = await getShop(data.shop_id);

  const at = new Date(data.starts_at);

  return (
    <div className="flex flex-col items-center gap-8 text-center" data-testid="confirmation">
      <svg viewBox="0 0 80 80" className="size-24 fill-none stroke-gold" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle className="confirm-ring" cx="40" cy="40" r="37" pathLength="1" transform="rotate(-90 40 40)" />
        <path className="confirm-tick" d="m26 41 10 10 19-21" pathLength="1" strokeWidth="2.5" />
      </svg>
      <h1 className="page-title">{t("confirmed")}</h1>
      <div className="card flex w-full flex-col gap-2">
        <p className="section-title first-letter:uppercase">
          {formatShopDateTime(at, locale, shop.timezone, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <p className="display text-5xl text-gold tabular-nums">{formatShopTime(at, locale, shop.timezone)}</p>
        <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
          {[
            [t("steps.service"), serviceName(data.services, locale)],
            [t("steps.barber"), data.barbers.display_name],
            [t("price"), formatMoney({ amount: data.price_amount, currency: shop.currency }, locale)],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1">
              <dt className="text-neutral-500">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="max-w-md text-neutral-600">{t("seeYou")}</p>
    </div>
  );
}

export default async function ConfirmedPage({ searchParams }: PageProps<"/[locale]/book/confirmed">) {
  const t = await getTranslations("Booking");
  return (
    <main className="wrap flex max-w-2xl flex-1 flex-col justify-center gap-10 py-16">
      <Suspense fallback={<div role="status" aria-label={t("loading")} className="skeleton h-96" />}>
        <Confirmation searchParams={searchParams as Promise<{ id?: string }>} />
      </Suspense>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/my-bookings" className="btn btn-primary">
          {t("myBookings")}
        </Link>
        <Link href="/" className="btn btn-ghost">
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
