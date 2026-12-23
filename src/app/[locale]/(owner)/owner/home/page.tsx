import { getLocale, getTranslations } from "next-intl/server";
import { OpeningHours } from "@/components/layout/opening-hours";
import { Field } from "@/components/ui/field";
import { serviceName } from "@/features/catalogue/schemas";
import { saveHomeContentAction, toggleHomeServiceAction } from "@/features/home/actions";
import { homeContentSchema, loadHomeData, MAX_REVIEWS, NETWORK_NAMES, SOCIAL_NETWORKS } from "@/features/home/content";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const languages = ["fr", "ar", "en"] as const;

export default async function OwnerHomeContentPage({ searchParams }: PageProps<"/[locale]/owner/home">) {
  const search = (await searchParams) as { done?: string; error?: string };
  const t = await getTranslations("Owner.home");
  const locale = (await getLocale()) as Locale;
  const profile = (await getCurrentProfile())!; // the layout lets the owner only
  const supabase = await createClient();
  const [{ data: shop }, { data: services }, { data: barbers }, { hours }] = await Promise.all([
    supabase.from("shops").select("name, home_content").eq("id", profile.shopId).single(),
    supabase
      .from("services")
      .select("id, name_fr, name_ar, name_en, active, show_on_home")
      .eq("shop_id", profile.shopId)
      .order("sort_order")
      .order("created_at"),
    supabase.from("barbers").select("id, display_name").eq("shop_id", profile.shopId).eq("active", true).order("sort_order").order("created_at"),
    loadHomeData(),
  ]);
  // Default texts, shown as placeholders: what the page says when a field is empty.
  const defaults = Object.fromEntries(
    await Promise.all(languages.map(async (l) => [l, await getTranslations({ locale: l, namespace: "Home" })] as const)),
  );
  const parsed = homeContentSchema.safeParse(shop?.home_content);
  const content = parsed.success ? parsed.data : {};
  const contact = content.contact ?? {};

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="page-title">{t("title")}</h1>
        <Link href="/" className="link text-sm">
          {t("view")}
        </Link>
      </div>
      <p className="text-sm text-neutral-600">{t("intro")}</p>

      {search.done ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-900">
          {search.done === "services" ? t("servicesSaved") : t("saved")}
        </p>
      ) : null}
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t("error")}
        </p>
      ) : null}

      <form action={saveHomeContentAction} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <fieldset className="card flex flex-col gap-3" data-testid="home-contact">
          <legend className="px-1 font-medium">{t("contact")}</legend>
          <p className="text-sm text-neutral-600">{t("contactHint")}</p>
          <Field label={t("shopName")} name="shopName" defaultValue={shop?.name} required maxLength={120} dir="auto" />
          <Field label={t("address")} name="contact.address" defaultValue={contact.address} maxLength={160} dir="auto" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("phone")} name="contact.phone" type="tel" defaultValue={contact.phone} pattern="\+?[0-9 \(\).\-]{6,24}" dir="ltr" />
            {(["maps", ...SOCIAL_NETWORKS] as const).map((key) => (
              <Field
                key={key}
                label={key === "maps" ? t("maps") : NETWORK_NAMES[key]}
                name={`contact.${key}`}
                type="url"
                pattern="https://.+"
                title={t("linkHint")}
                placeholder="https://"
                defaultValue={contact[key]}
                maxLength={300}
                dir="ltr"
              />
            ))}
          </div>
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <p className="text-sm font-medium">{t("hours")}</p>
            <div className="max-w-xs text-sm">
              <OpeningHours hours={hours} />
            </div>
            <p className="text-sm text-neutral-600">
              {t("hoursHint")}{" "}
              <Link href="/owner/barbers" className="link">
                {t("hoursEdit")}
              </Link>
            </p>
          </div>
        </fieldset>

        {languages.map((l) => {
          const texts = content[l] ?? {};
          const dir = l === "ar" ? "rtl" : "ltr";
          const d = defaults[l]!;
          return (
            <fieldset key={l} className="flex flex-col gap-3 card" data-testid={`home-${l}`}>
              <legend className="px-1 font-medium">{t(`language.${l}`)}</legend>
              <Field label={t("eyebrow")} name={`${l}.eyebrow`} defaultValue={texts.eyebrow ?? ""} placeholder={d("eyebrow")} maxLength={60} dir={dir} />
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t("heading")}</span>
                <textarea
                  name={`${l}.title`}
                  defaultValue={texts.title ?? ""}
                  placeholder={d("title")}
                  maxLength={80}
                  rows={2}
                  dir={dir}
                  className="rounded-md border border-neutral-300 px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t("subtitle")}</span>
                <textarea
                  name={`${l}.subtitle`}
                  defaultValue={texts.subtitle ?? ""}
                  placeholder={d("subtitle")}
                  maxLength={200}
                  rows={2}
                  dir={dir}
                  className="rounded-md border border-neutral-300 px-3 py-2"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <Field
                    key={i}
                    label={t("feature", { n: i + 1 })}
                    name={`${l}.feature${i}`}
                    defaultValue={texts.features?.[i] ?? ""}
                    placeholder={i < 3 ? d(`feature${(i + 1) as 1 | 2 | 3}`) : ""}
                    maxLength={40}
                    dir={dir}
                  />
                ))}
              </div>
            </fieldset>
          );
        })}
        <p className="text-xs text-neutral-500">{t("emptyHint")}</p>

        <fieldset className="card flex flex-col gap-6" data-testid="home-barbers">
          <legend className="px-1 font-medium">{t("barbers")}</legend>
          {(barbers ?? []).map((b) => {
            const own = content.barbers?.[b.id];
            return (
              <div key={b.id} className="flex flex-col gap-3">
                <input type="hidden" name="barberId" value={b.id} />
                <p className="section-title">{b.display_name}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {languages.map((l) => (
                    <Field
                      key={l}
                      label={t("specialty", { language: t(`language.${l}`) })}
                      name={`barber.${b.id}.${l}`}
                      defaultValue={own?.[l]}
                      maxLength={80}
                      dir={l === "ar" ? "rtl" : "ltr"}
                    />
                  ))}
                  <Field label={t("since")} name={`barber.${b.id}.since`} type="number" min={1950} max={2100} defaultValue={own?.since} dir="ltr" />
                </div>
              </div>
            );
          })}
        </fieldset>

        <fieldset className="card flex flex-col gap-5" data-testid="home-reviews">
          <legend className="px-1 font-medium">{t("reviews")}</legend>
          <p className="text-sm text-neutral-600">{t("reviewsHint")}</p>
          {Array.from({ length: MAX_REVIEWS }, (_, i) => {
            const review = content.reviews?.[i];
            return (
              <div key={i} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_10rem]">
                <Field label={t("reviewName", { n: i + 1 })} name={`review.${i}.name`} defaultValue={review?.name} maxLength={60} dir="auto" />
                <Field label={t("reviewRating")} name={`review.${i}.rating`} type="number" min={1} max={5} defaultValue={review?.rating} dir="ltr" />
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-sm font-medium">{t("reviewText", { n: i + 1 })}</span>
                  <textarea
                    name={`review.${i}.text`}
                    defaultValue={review?.text}
                    maxLength={320}
                    rows={2}
                    dir="auto"
                    className="rounded-md border border-neutral-300 px-3 py-2"
                  />
                </label>
              </div>
            );
          })}
        </fieldset>
        <button type="submit" className="btn btn-primary self-start">
          {t("save")}
        </button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="section-title">{t("services")}</h2>
        <p className="text-sm text-neutral-600">{t("servicesHint")}</p>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {(services ?? []).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3" data-testid="home-service">
              <span className={s.active ? "" : "text-neutral-500"}>
                {serviceName(s, locale)}
                {!s.active ? <span className="text-xs"> · {t("inactive")}</span> : null}
              </span>
              {s.active ? (
                <form action={toggleHomeServiceAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="show" value={s.show_on_home ? "false" : "true"} />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    {s.show_on_home ? t("hide") : t("show")}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
