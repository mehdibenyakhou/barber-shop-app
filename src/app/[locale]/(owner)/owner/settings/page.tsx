import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { saveSettingsAction } from "@/features/settings/actions";
import { cutoffChoices, timezoneChoices } from "@/features/settings/schemas";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { formatMoney, SUPPORTED_CURRENCIES } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

type LoyaltyT = Awaited<ReturnType<typeof getTranslations<"Loyalty">>>;

const selectClass = "rounded-md border border-neutral-300 px-3 py-2";

export default async function SettingsPage() {
  const t = await getTranslations("Owner.settings");
  const locale = (await getLocale()) as Locale;
  const [tFr, tAr, tEn] = await Promise.all(
    (["fr", "ar", "en"] as const).map((l) => getTranslations({ locale: l, namespace: "Loyalty" })),
  ) as [LoyaltyT, LoyaltyT, LoyaltyT];
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select(
      "name, currency, timezone, default_locale, cancel_cutoff_minutes, reminder_day_before, reminder_same_day, loyalty_enabled, loyalty_stamps_required, loyalty_reward_fr, loyalty_reward_ar, loyalty_reward_en, absent_after_days",
    )
    .eq("id", profile.shopId)
    .single();
  if (!shop) return null;

  const cutoffLabel = (minutes: number) =>
    minutes === 0
      ? t("cutoffNone")
      : minutes % 60 === 0
        ? t("cutoffHours", { count: minutes / 60 })
        : t("cutoffMinutes", { count: minutes });

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600">{t("intro")}</p>
      </div>
      <ActionForm action={saveSettingsAction} submitLabel={t("save")} className="flex flex-col gap-5">
        <input type="hidden" name="locale" value={locale} />
        <fieldset className="choice-card flex flex-col gap-3">
          <legend className="px-1 font-medium">{t("shop")}</legend>
          <Field label={t("name")} name="name" defaultValue={shop.name} required maxLength={120} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t("currency")}</span>
              <select name="currency" defaultValue={shop.currency} className={selectClass}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c} · {formatMoney({ amount: 150000, currency: c }, locale)}
                  </option>
                ))}
              </select>
              <span className="text-xs text-neutral-500">{t("currencyHint")}</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t("timezone")}</span>
              <select name="timezone" defaultValue={shop.timezone} className={selectClass} dir="ltr">
                {timezoneChoices(shop.timezone).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t("defaultLocale")}</span>
              <select name="defaultLocale" defaultValue={shop.default_locale} className={selectClass}>
                <option value="fr">Français</option>
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
              <span className="text-xs text-neutral-500">{t("defaultLocaleHint")}</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="choice-card flex flex-col gap-3">
          <legend className="px-1 font-medium">{t("bookings")}</legend>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("cutoff")}</span>
            <select name="cancelCutoffMinutes" defaultValue={String(shop.cancel_cutoff_minutes)} className={selectClass}>
              {cutoffChoices(shop.cancel_cutoff_minutes).map((m) => (
                <option key={m} value={m}>
                  {cutoffLabel(m)}
                </option>
              ))}
            </select>
            <span className="text-xs text-neutral-500">{t("cutoffHint")}</span>
          </label>
        </fieldset>

        <fieldset className="choice-card flex flex-col gap-3">
          <legend className="px-1 font-medium">{t("reminders")}</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="reminderDayBefore" defaultChecked={shop.reminder_day_before} className="size-4" />
            <span className="text-sm">{t("reminderDayBefore")}</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="reminderSameDay" defaultChecked={shop.reminder_same_day} className="size-4" />
            <span className="text-sm">{t("reminderSameDay")}</span>
          </label>
          <span className="text-xs text-neutral-500">{t("remindersHint")}</span>
        </fieldset>

        <fieldset className="choice-card flex flex-col gap-3">
          <legend className="px-1 font-medium">{t("loyalty")}</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="loyaltyEnabled" defaultChecked={shop.loyalty_enabled} className="size-4" />
            <span className="text-sm">{t("loyaltyEnabled")}</span>
          </label>
          <span className="text-xs text-neutral-500">{t("loyaltyHint")}</span>
          <Field
            label={t("loyaltyStamps")}
            name="loyaltyStampsRequired"
            type="number"
            min={2}
            max={20}
            required
            defaultValue={shop.loyalty_stamps_required}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("rewardFr")} name="loyaltyRewardFr" maxLength={80} defaultValue={shop.loyalty_reward_fr ?? ""} placeholder={tFr("defaultReward")} dir="ltr" />
            <Field label={t("rewardAr")} name="loyaltyRewardAr" maxLength={80} defaultValue={shop.loyalty_reward_ar ?? ""} placeholder={tAr("defaultReward")} dir="rtl" />
            <Field label={t("rewardEn")} name="loyaltyRewardEn" maxLength={80} defaultValue={shop.loyalty_reward_en ?? ""} placeholder={tEn("defaultReward")} dir="ltr" />
          </div>
          <span className="text-xs text-neutral-500">{t("rewardHint")}</span>
          <Field
            label={t("absentAfter")}
            hint={t("absentAfterHint")}
            name="absentAfterDays"
            type="number"
            min={7}
            max={365}
            required
            defaultValue={shop.absent_after_days}
          />
        </fieldset>
      </ActionForm>
    </main>
  );
}
