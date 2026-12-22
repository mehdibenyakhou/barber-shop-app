import { getLocale, getTranslations } from "next-intl/server";
import { remindAbsentAction } from "@/features/loyalty/actions";
import { loadAbsentClients } from "@/features/loyalty/queries";
import { canRemind, daysSince } from "@/features/loyalty/absence";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { formatShopDateTime } from "@/lib/dates";

export default async function AbsentClientsPage({ searchParams }: PageProps<"/[locale]/staff/clients/absent">) {
  const search = (await searchParams) as { done?: string; error?: string };
  const t = await getTranslations("Absent");
  const locale = (await getLocale()) as Locale;
  const profile = (await getCurrentProfile())!; // the layout lets staff only
  const [shop, clients] = await Promise.all([getShop(profile.shopId), loadAbsentClients()]);
  const now = new Date();
  const day = (d: Date) => formatShopDateTime(d, locale, shop.timezone, { day: "numeric", month: "short", year: "numeric" });

  return (
    <main className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link href="/staff/clients" className="link text-sm">
          {t("back")}
        </Link>
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600">{t("intro", { days: shop.absent_after_days })}</p>
      </div>
      {search.done === "reminded" ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-900">
          {t("reminded")}
        </p>
      ) : null}
      {search.error ? (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t("remindError")}
        </p>
      ) : null}
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("none")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {clients.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-3" data-testid="absent-client">
              <div className="flex flex-col gap-1">
                <Link href={`/staff/clients/${c.id}`} className="font-medium hover:text-gold-light">
                  {c.fullName}
                </Link>
                <span className="text-sm text-neutral-600">
                  {t("lastVisit", { days: daysSince(c.lastVisitAt, now), date: day(c.lastVisitAt) })}
                  {c.stamps > 0 ? ` · ${t("stamps", { count: c.stamps })}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {c.phone ? (
                  <a href={`tel:${c.phone}`} className="btn btn-ghost btn-sm" dir="ltr">
                    {c.phone}
                  </a>
                ) : null}
                {!c.hasAccount ? (
                  <span className="text-xs text-neutral-500">{t("noAccount")}</span>
                ) : canRemind(c.lastReminderAt, now) ? (
                  <form action={remindAbsentAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="clientId" value={c.id} />
                    <button type="submit" className="btn btn-secondary btn-sm">
                      {t("remind")}
                    </button>
                  </form>
                ) : (
                  <span className="text-xs text-neutral-500">{t("remindedOn", { date: day(c.lastReminderAt!) })}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
