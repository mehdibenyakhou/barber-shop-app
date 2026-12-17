import { getLocale, getTranslations } from "next-intl/server";
import { Field } from "@/components/ui/field";
import { serviceName } from "@/features/catalogue/schemas";
import { saveHomeContentAction, toggleHomeServiceAction } from "@/features/home/actions";
import { homeContentSchema } from "@/features/home/content";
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
  const [{ data: shop }, { data: services }] = await Promise.all([
    supabase.from("shops").select("home_content").eq("id", profile.shopId).single(),
    supabase
      .from("services")
      .select("id, name_fr, name_ar, name_en, active, show_on_home")
      .eq("shop_id", profile.shopId)
      .order("sort_order")
      .order("created_at"),
  ]);
  // Default texts, shown as placeholders: what the page says when a field is empty.
  const defaults = Object.fromEntries(
    await Promise.all(languages.map(async (l) => [l, await getTranslations({ locale: l, namespace: "Home" })] as const)),
  );
  const parsed = homeContentSchema.safeParse(shop?.home_content);
  const content = parsed.success ? parsed.data : {};

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <Link href="/" className="text-sm underline">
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
        {languages.map((l) => {
          const texts = content[l] ?? {};
          const dir = l === "ar" ? "rtl" : "ltr";
          const d = defaults[l]!;
          return (
            <fieldset key={l} className="flex flex-col gap-3 rounded-lg border border-neutral-200 p-4" data-testid={`home-${l}`}>
              <legend className="px-1 font-medium">{t(`language.${l}`)}</legend>
              <Field label={t("eyebrow")} name={`${l}.eyebrow`} defaultValue={texts.eyebrow ?? ""} placeholder={d("eyebrow")} maxLength={60} dir={dir} />
              <Field label={t("heading")} name={`${l}.title`} defaultValue={texts.title ?? ""} placeholder={d("title")} maxLength={80} dir={dir} />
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
        <button type="submit" className="self-start rounded-md bg-gold hover:bg-gold-light px-4 py-2 text-ink">
          {t("save")}
        </button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{t("services")}</h2>
        <p className="text-sm text-neutral-600">{t("servicesHint")}</p>
        <ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200">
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
                  <button type="submit" className="rounded border border-neutral-300 px-2 py-0.5 text-sm">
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
