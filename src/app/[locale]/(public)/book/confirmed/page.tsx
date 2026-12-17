import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { serviceName } from "@/features/catalogue/schemas";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop } from "@/lib/auth/session";
import { formatShopDateTime } from "@/lib/dates";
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

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-green-300 bg-green-50 p-4" data-testid="confirmation">
      <p className="font-medium">{t("confirmed")}</p>
      <p>{serviceName(data.services, locale)} · {data.barbers.display_name}</p>
      <p>{formatShopDateTime(new Date(data.starts_at), locale, shop.timezone)}</p>
      <p>{formatMoney({ amount: data.price_amount, currency: shop.currency }, locale)}</p>
    </div>
  );
}

export default async function ConfirmedPage({ searchParams }: PageProps<"/[locale]/book/confirmed">) {
  const t = await getTranslations("Booking");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<p className="text-sm text-neutral-500">{t("loading")}</p>}>
        <Confirmation searchParams={searchParams as Promise<{ id?: string }>} />
      </Suspense>
      <Link href="/my-bookings" className="text-sm underline">
        {t("myBookings")}
      </Link>
      <Link href="/" className="text-sm underline">
        {t("home")}
      </Link>
    </main>
  );
}
