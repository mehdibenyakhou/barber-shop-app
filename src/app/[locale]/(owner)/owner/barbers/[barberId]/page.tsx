import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import {
  addTimeOffAction,
  deleteTimeOffAction,
  resetBarberPasswordAction,
  saveHoursAction,
  savePriceOverrideAction,
} from "@/features/staff/actions";
import { formatPeriods, WEEK_ORDER } from "@/features/staff/hours";
import { serviceName } from "@/features/catalogue/schemas";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { addMinutes, formatShopDateTime } from "@/lib/dates";
import { formatMoney, toDecimalString } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export default async function BarberPage({ params }: PageProps<"/[locale]/owner/barbers/[barberId]">) {
  const { barberId } = await params;
  const t = await getTranslations("Owner.barber");
  const tDays = await getTranslations("Weekdays");
  const locale = (await getLocale()) as Locale;
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const shop = await getShop(profile.shopId);
  const supabase = await createClient();

  const { data: barber } = await supabase
    .from("barbers")
    .select("id, display_name, profile_id")
    .eq("id", barberId)
    .eq("shop_id", profile.shopId)
    .maybeSingle();
  if (!barber) notFound();

  const [{ data: hours }, { data: timeOff }, { data: services }, { data: overrides }] = await Promise.all([
    supabase.from("working_hours").select("weekday, start_minute, end_minute").eq("barber_id", barber.id),
    supabase.from("time_off").select("id, starts_at, ends_at, note").eq("barber_id", barber.id).order("starts_at"),
    supabase.from("services").select("id, name_fr, name_ar, name_en, price_amount").eq("shop_id", profile.shopId).eq("active", true).order("sort_order"),
    supabase.from("barber_service_prices").select("service_id, price_amount").eq("barber_id", barber.id),
  ]);

  const dayText = (weekday: number) =>
    formatPeriods((hours ?? []).filter((h) => h.weekday === weekday).map((h) => ({ start: h.start_minute, end: h.end_minute })));
  const override = (serviceId: string) => overrides?.find((o) => o.service_id === serviceId)?.price_amount;
  const dateOnly: Intl.DateTimeFormatOptions = { dateStyle: "medium" };

  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{barber.display_name}</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t("hours")}</h2>
        <p className="text-sm text-neutral-600">{t("hoursHint")}</p>
        {WEEK_ORDER.map((weekday) => (
          <ActionForm key={weekday} action={saveHoursAction} submitLabel={t("save")} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="barberId" value={barber.id} />
            <input type="hidden" name="weekday" value={weekday} />
            <Field
              className="min-w-64 flex-1"
              label={tDays(String(weekday) as "1")}
              name="periods"
              defaultValue={dayText(weekday)}
              placeholder={t("dayOff")}
              dir="ltr"
            />
          </ActionForm>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t("timeOff")}</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {(timeOff ?? []).length === 0 ? <li className="text-neutral-500">{t("noTimeOff")}</li> : null}
          {(timeOff ?? []).map((off) => (
            <li key={off.id} className="flex items-center justify-between gap-3 rounded border border-neutral-200 p-2">
              <span>
                {formatShopDateTime(new Date(off.starts_at), locale, shop.timezone, dateOnly)} →{" "}
                {formatShopDateTime(addMinutes(new Date(off.ends_at), -1), locale, shop.timezone, dateOnly)}
                {off.note ? ` · ${off.note}` : ""}
              </span>
              <form action={deleteTimeOffAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="barberId" value={barber.id} />
                <input type="hidden" name="id" value={off.id} />
                <button type="submit" className="link-danger">
                  {t("remove")}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <ActionForm action={addTimeOffAction} submitLabel={t("addTimeOff")} className="flex flex-wrap items-end gap-3" resetOnSuccess>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="barberId" value={barber.id} />
          <Field label={t("from")} name="startDay" type="date" required />
          <Field label={t("to")} name="endDay" type="date" required />
          <Field label={t("note")} name="note" maxLength={200} />
        </ActionForm>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t("prices")}</h2>
        <p className="text-sm text-neutral-600">{t("pricesHint")}</p>
        {(services ?? []).map((service) => {
          const own = override(service.id);
          return (
            <ActionForm key={service.id} action={savePriceOverrideAction} submitLabel={t("save")} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="barberId" value={barber.id} />
              <input type="hidden" name="serviceId" value={service.id} />
              <Field
                className="min-w-64 flex-1"
                label={`${serviceName(service, locale)} (${t("defaultPrice", { price: formatMoney({ amount: service.price_amount, currency: shop.currency }, locale) })})`}
                name="price"
                inputMode="decimal"
                defaultValue={own === undefined ? "" : toDecimalString(own, shop.currency)}
                dir="ltr"
              />
            </ActionForm>
          );
        })}
      </section>

      {barber.profile_id ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{t("resetPassword")}</h2>
          <p className="text-sm text-neutral-600">{t("resetPasswordHint")}</p>
          <ActionForm action={resetBarberPasswordAction} submitLabel={t("resetPassword")} className="flex flex-wrap items-end gap-3" resetOnSuccess>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="barberId" value={barber.id} />
            <input type="hidden" name="profileId" value={barber.profile_id} />
            <Field label={t("newPassword")} name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
          </ActionForm>
        </section>
      ) : null}
    </main>
  );
}
