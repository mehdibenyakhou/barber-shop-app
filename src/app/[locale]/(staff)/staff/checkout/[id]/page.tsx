import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { serviceName } from "@/features/catalogue/schemas";
import type { PaymentMethod } from "@/features/checkout/form";
import { loadCard } from "@/features/loyalty/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { ltr } from "@/lib/auth/identifier";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { formatShopDateTime } from "@/lib/dates";
import { formatMoney, toDecimalString } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

const BACK = /^\/(fr|ar|en)\/staff(\?[\w=&%-]*)?$/;
const ERRORS = ["form", "amount", "stock", "paid", "closed", "unexpected"] as const;

export default async function CheckoutPage({ params, searchParams }: PageProps<"/[locale]/staff/checkout/[id]">) {
  const { id } = await params;
  const search = (await searchParams) as { back?: string; error?: string };
  const t = await getTranslations("Checkout");
  const tLoyalty = await getTranslations("Loyalty");
  const tPhone = await getTranslations("Phone");
  const locale = (await getLocale()) as Locale;
  const profile = (await getCurrentProfile())!; // the layout lets staff only
  const shop = await getShop(profile.shopId);
  const back = search.back && BACK.test(search.back) ? search.back : `/${locale}/staff`;

  const supabase = await createClient();
  const { data: visit } = await supabase
    .from("appointments")
    .select("id, client_id, status, starts_at, price_amount, client_name, services(name_fr, name_ar, name_en), barbers(display_name), client:profiles!appointments_client_profile_id_fkey(full_name), file:clients!appointments_client_fkey(profile:profiles!clients_profile_id_fkey(role, phone, phone_confirmed_at)), payments(total_amount, tip_amount, method)")
    .eq("id", id)
    .maybeSingle();
  if (!visit) notFound();

  const card = await loadCard(visit.client_id);
  const { data: products } = await supabase
    .from("products")
    .select("id, name, price_amount, quantity")
    .eq("shop_id", profile.shopId)
    .eq("active", true)
    .order("name");

  type Paid = { total_amount: number | null; tip_amount: number; method: PaymentMethod };
  const paidRows = visit.payments as Paid | Paid[] | null;
  const payment = Array.isArray(paidRows) ? paidRows[0] : paidRows;
  const error = ERRORS.find((e) => e === search.error);
  const account = visit.file.profile;
  const phoneUnconfirmed = account?.role === "client" && account.phone !== null && account.phone_confirmed_at === null;
  const open = !payment && (visit.status === "booked" || visit.status === "done");

  return (
    <main className="flex max-w-2xl flex-col gap-5">
      <div>
        <Link href={back.replace(/^\/(fr|ar|en)/, "")} className="link text-sm">
          {t("back")}
        </Link>
        <h1 className="mt-2 text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600" data-testid="checkout-visit">
          {visit.client?.full_name ?? visit.client_name} · {visit.services ? serviceName(visit.services, locale) : ""} ·{" "}
          {visit.barbers?.display_name} · {formatShopDateTime(new Date(visit.starts_at), locale, shop.timezone, { weekday: "short", hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>

      {card?.rules.enabled ? (
        <p className="choice-card text-sm" data-testid="checkout-loyalty">
          {card.progress.full
            ? tLoyalty("staffFull", { reward: card.rules.reward[locale] ?? tLoyalty("defaultReward") })
            : tLoyalty("staffProgress", { stamps: card.progress.stamps, required: card.progress.required })}{" "}
          <Link href={`/staff/clients/${visit.client_id}`} className="link">
            {tLoyalty("openFile")}
          </Link>
        </p>
      ) : null}

      {phoneUnconfirmed ? (
        <p className="choice-card text-sm" data-testid="checkout-phone">
          {tPhone("staffTitle", { phone: ltr(account.phone!) })}{" "}
          <Link href={`/staff/clients/${visit.client_id}`} className="link">
            {tLoyalty("openFile")}
          </Link>
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t(`errors.${error}`)}
        </p>
      ) : null}

      {payment ? (
        <p role="status" className="choice-card text-sm" data-testid="already-paid">
          {t("alreadyPaid", {
            total: formatMoney({ amount: payment.total_amount ?? 0, currency: shop.currency }, locale),
            method: t(`methods.${payment.method}`),
            tip: formatMoney({ amount: payment.tip_amount, currency: shop.currency }, locale),
          })}
        </p>
      ) : open ? (
        <CheckoutForm
          locale={locale}
          currency={shop.currency}
          back={back}
          appointmentId={visit.id}
          defaultService={toDecimalString(visit.price_amount, shop.currency)}
          products={(products ?? []).map((p) => ({ id: p.id, name: p.name, price: p.price_amount, stock: p.quantity }))}
        />
      ) : (
        <p className="text-sm text-neutral-600">{t("closed")}</p>
      )}
    </main>
  );
}
