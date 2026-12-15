import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { saveServiceAction, toggleServiceAction } from "@/features/catalogue/actions";
import { serviceName, type ServiceRow } from "@/features/catalogue/schemas";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import type { Locale } from "@/i18n/routing";
import { formatMoney, toDecimalString } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export default async function ServicesPage() {
  const t = await getTranslations("Owner.services");
  const locale = (await getLocale()) as Locale;
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const shop = await getShop(profile.shopId);
  const supabase = await createClient();
  const { data: services } = await supabase
    .from("services")
    .select("id, name_fr, name_ar, name_en, duration_minutes, price_amount, active, sort_order")
    .eq("shop_id", profile.shopId)
    .order("sort_order")
    .order("created_at");

  const fields = (service?: ServiceRow) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("nameFr")} name="nameFr" defaultValue={service?.name_fr} required maxLength={80} />
        <Field label={t("nameAr")} name="nameAr" defaultValue={service?.name_ar} required maxLength={80} dir="rtl" />
        <Field label={t("nameEn")} name="nameEn" defaultValue={service?.name_en} required maxLength={80} dir="ltr" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("duration")} name="durationMinutes" type="number" min={5} max={480} step={5} defaultValue={service?.duration_minutes ?? 30} required />
        <Field
          label={t("price", { currency: shop.currency })}
          name="price"
          inputMode="decimal"
          defaultValue={service ? toDecimalString(service.price_amount, shop.currency) : ""}
          required
          dir="ltr"
        />
      </div>
    </>
  );

  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <ul className="flex flex-col gap-3">
        {(services ?? []).map((service) => (
          <li key={service.id} className="rounded-lg border border-neutral-200 p-4" data-testid="service-row">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-medium">{serviceName(service, locale)}</span>{" "}
                <span className="text-sm text-neutral-600">
                  · {t("minutes", { count: service.duration_minutes })} · {formatMoney({ amount: service.price_amount, currency: shop.currency }, locale)}
                </span>
                {!service.active ? <span className="ms-2 rounded bg-neutral-200 px-2 text-xs">{t("inactive")}</span> : null}
              </div>
              <form action={toggleServiceAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={service.id} />
                <input type="hidden" name="active" value={service.active ? "false" : "true"} />
                <button type="submit" className="btn btn-secondary btn-sm">
                  {service.active ? t("deactivate") : t("activate")}
                </button>
              </form>
            </div>
            <details>
              <summary className="cursor-pointer text-sm">{t("edit")}</summary>
              <div className="pt-3">
                <ActionForm action={saveServiceAction} submitLabel={t("save")}>
                  {fields(service)}
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ul>

      <section className="rounded-lg border border-dashed border-neutral-300 p-4">
        <h2 className="mb-3 font-medium">{t("add")}</h2>
        <ActionForm action={saveServiceAction} submitLabel={t("create")} resetOnSuccess>
          {fields()}
        </ActionForm>
      </section>
    </main>
  );
}
