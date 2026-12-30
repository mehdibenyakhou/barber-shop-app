import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { ColumnChart, SERIES } from "@/components/reports/column-chart";
import { ReportTable } from "@/components/reports/report-table";
import { serviceName } from "@/features/catalogue/schemas";
import type { ExportName } from "@/features/reports/csv";
import { parsePeriod, PRESETS, type DayRange } from "@/features/reports/period";
import { loadReport } from "@/features/reports/queries";
import { average, change, hourRange, isDaily, trend, weekdayRange } from "@/features/reports/report";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getShop, requireOwner } from "@/lib/auth/session";
import { shopDayKey } from "@/lib/dates";
import { formatMoney, intlLocale, toDecimalString } from "@/lib/money";

type Search = { period?: string; day?: string; from?: string; to?: string };

export default async function ReportsPage({ searchParams }: PageProps<"/[locale]/owner/reports">) {
  const search = (await searchParams) as Search;
  await connection(); // "today" is per request
  const t = await getTranslations("Owner.reports");
  const tWeekdays = await getTranslations("Weekdays");
  const locale = (await getLocale()) as Locale;
  const profile = await requireOwner();
  const shop = await getShop(profile.shopId);
  const today = shopDayKey(new Date(), shop.timezone);
  const period = parsePeriod(search, today);
  const [report, before] = await Promise.all([loadReport(period), loadReport(period.compare)]);
  const { totals, attendance } = report;

  // ---------------------------------------------------------------- formats
  const money = (amount: number) => formatMoney({ amount, currency: shop.currency }, locale);
  const number = new Intl.NumberFormat(intlLocale(locale));
  const compact = new Intl.NumberFormat(intlLocale(locale), { notation: "compact", maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(intlLocale(locale), { style: "percent", maximumFractionDigits: 0 });
  const signed = new Intl.NumberFormat(intlLocale(locale), { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" });
  const tick = (amount: number) => compact.format(Number(toDecimalString(Math.round(amount), shop.currency)));
  // Days are plain calendar days here: noon UTC never falls on another one.
  const day = (key: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: "UTC" }).format(new Date(`${key.length === 7 ? `${key}-01` : key}T12:00:00Z`));
  const range = ({ from, to }: DayRange, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
    from === to ? day(from, options) : `${day(from, options)} – ${day(to, options)}`;

  const title =
    period.preset === "month" ? day(period.from, { month: "long", year: "numeric" })
    : period.preset === "year" ? day(period.from, { year: "numeric" })
    : period.preset === "today" ? day(period.from, { dateStyle: "full" })
    : range(period);
  const csv = (table: ExportName) => ({
    href: `/api/reports?${new URLSearchParams({ table, from: period.from, to: period.to, lang: locale })}`,
    label: t("download"),
  });

  // ---------------------------------------------------------------- figures
  const basket = average(totals.revenue, totals.visits);
  const basketBefore = average(before.totals.revenue, before.totals.visits);
  const tiles = [
    { key: "revenue", value: money(totals.revenue), change: change(totals.revenue, before.totals.revenue) },
    { key: "visits", value: number.format(totals.visits), change: change(totals.visits, before.totals.visits) },
    { key: "average", value: basket === null ? "–" : money(basket), change: basket === null || basketBefore === null ? null : change(basket, basketBefore) },
    { key: "tips", value: money(totals.tips), change: change(totals.tips, before.totals.tips) },
  ] as const;
  const points = trend(report.days, period);
  const daily = isDaily(period);
  const sameMonth = period.from.slice(0, 7) === period.to.slice(0, 7);
  const hours = hourRange(report.hours);
  const visits = (count: number) => t("visitCount", { count });
  const productRevenue = report.products.reduce((sum, p) => sum + p.revenue, 0);
  const productCost = report.products.reduce((sum, p) => sum + p.cost, 0);
  const share = (amount: number, total: number) => (total > 0 ? percent.format(amount / total) : "–");

  return (
    <main className="flex min-w-0 flex-col gap-6">
      <div>
        <h1 className="page-title">{t("title")}</h1>
        <p className="mt-1 text-sm text-neutral-600">{t("intro")}</p>
      </div>

      <section className="flex flex-col gap-3" aria-label={t("period")}>
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label={t("period")}>
          {PRESETS.map((preset) => (
            <Link
              key={preset}
              href={`/owner/reports?period=${preset}`}
              aria-current={period.preset === preset ? "page" : undefined}
              className={`chip ${period.preset === preset ? "chip-active" : ""}`}
            >
              {t(`presets.${preset}`)}
            </Link>
          ))}
        </nav>
        <details open={period.preset === "custom"}>
          <summary className="w-fit cursor-pointer py-2 text-sm">{t("presets.custom")}</summary>
          <form action={`/${locale}/owner/reports`} className="flex flex-wrap items-end gap-3 pt-1 text-sm">
            {(["from", "to"] as const).map((name) => (
              <label key={name} className="flex flex-col gap-1">
                {t(name)}
                {/* A new key when the period changes: the field shows the days on screen. */}
                <input key={period[name]} type="date" name={name} required defaultValue={period[name]} className="min-h-11 rounded-md border border-neutral-300 px-3 py-2" />
              </label>
            ))}
            <button type="submit" className="btn btn-secondary btn-sm">
              {t("show")}
            </button>
          </form>
        </details>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {period.previousDay ? (
            <Link href={`/owner/reports?period=${period.preset}&day=${period.previousDay}`} className="chip" aria-label={t("previous")}>
              ‹
            </Link>
          ) : null}
          <p className="px-1 font-medium" data-testid="report-period">
            {title}
          </p>
          {period.nextDay ? (
            <Link href={`/owner/reports?period=${period.preset}&day=${period.nextDay}`} className="chip" aria-label={t("next")}>
              ›
            </Link>
          ) : null}
        </div>
        {totals.visits > 0 ? (
          <a href={csv("sales").href} download className="btn btn-primary btn-sm">
            {t("downloadSales")}
          </a>
        ) : null}
      </div>

      <section className="flex flex-col gap-2" aria-label={t("totals")}>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.key} className="choice-card flex flex-col gap-1" data-testid={`tile-${tile.key}`}>
              <dt className="text-sm text-neutral-600">{t(tile.key)}</dt>
              <dd className="text-xl font-semibold sm:text-2xl">{tile.value}</dd>
              {tile.change === null ? null : (
                <dd className={`text-sm ${tile.change < 0 ? "text-red-700" : tile.change > 0 ? "text-green-700" : "text-neutral-500"}`}>
                  <bdi>{signed.format(tile.change)}</bdi>
                </dd>
              )}
            </div>
          ))}
        </dl>
        <p className="text-xs text-neutral-500">{t("comparedWith", { period: range(period.compare) })}</p>
      </section>

      {attendance.unpaid > 0 ? (
        <p role="note" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="unpaid">
          {t("unpaidAlert", { count: attendance.unpaid, amount: money(attendance.unpaidAmount) })}
        </p>
      ) : null}

      {totals.visits > 0 && points.length > 1 ? (
        <section className="card flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">{daily ? t("byDay") : t("byMonth")}</h2>
            <ul className="flex gap-4 text-sm text-neutral-700">
              {[t("services"), t("productsSold")].map((name, i) => (
                <li key={name} className="flex items-center gap-2">
                  <span className={`size-3 rounded-[2px] ${SERIES[i]}`} />
                  {name}
                </li>
              ))}
            </ul>
          </div>
          <ColumnChart
            label={daily ? t("byDay") : t("byMonth")}
            formatTick={tick}
            columns={points.map((p) => ({
              key: p.key,
              label: day(p.key, !daily ? { month: "short" } : sameMonth ? { day: "numeric" } : { day: "numeric", month: "numeric" }),
              title: day(p.key, daily ? { weekday: "long", day: "numeric", month: "long" } : { month: "long", year: "numeric" }),
              values: [p.services, p.products],
              details: [`${t("services")} : ${money(p.services)}`, `${t("productsSold")} : ${money(p.products)}`, visits(p.visits)],
            }))}
          />
          <details>
            <summary className="w-fit cursor-pointer py-2 text-sm">{t("figures")}</summary>
            <ReportTable
              id="report-days"
              title={daily ? t("byDay") : t("byMonth")}
              head={[daily ? t("date") : t("month"), t("visits"), t("services"), t("productsSold"), t("revenue")]}
              rows={points
                .filter((p) => p.visits > 0)
                .map((p) => ({
                  key: p.key,
                  cells: [
                    day(p.key, daily ? { weekday: "short", day: "numeric", month: "short" } : { month: "long", year: "numeric" }),
                    number.format(p.visits), money(p.services), money(p.products), money(p.revenue),
                  ],
                }))}
              empty={t("empty")}
              download={csv("days")}
            />
          </details>
        </section>
      ) : null}

      <ReportTable
        id="report-methods"
        title={t("byMethod")}
        note={t("methodNote")}
        head={[t("method"), t("visits"), t("revenue"), t("tips"), t("collected")]}
        rows={report.methods.map((m) => ({
          key: m.method,
          cells: [t(`methods.${m.method}`), number.format(m.visits), money(m.revenue), money(m.tips), money(m.revenue + m.tips)],
        }))}
        total={[t("total"), number.format(totals.visits), money(totals.revenue), money(totals.tips), money(totals.revenue + totals.tips)]}
        empty={t("empty")}
      />

      <ReportTable
        id="report-barbers"
        title={t("byBarber")}
        head={[t("barber"), t("visits"), t("services"), t("productsSold"), t("revenue"), t("average"), t("tips"), t("noShow")]}
        rows={report.barbers.map((b) => {
          const own = average(b.revenue, b.visits);
          return {
            key: b.id,
            cells: [
              b.name, number.format(b.visits), money(b.services), money(b.products), money(b.revenue),
              own === null ? "–" : money(own), money(b.tips), number.format(b.noShows),
            ],
          };
        })}
        empty={t("empty")}
        download={csv("barbers")}
      />

      <ReportTable
        id="report-services"
        title={t("byService")}
        head={[t("service"), t("visits"), t("revenue"), t("share")]}
        rows={report.services.map((s) => ({
          key: s.id,
          cells: [serviceName(s, locale), number.format(s.visits), money(s.revenue), share(s.revenue, totals.services)],
        }))}
        empty={t("empty")}
        download={csv("services")}
      />

      <ReportTable
        id="report-products"
        title={t("byProduct")}
        note={t("productNote")}
        head={[t("product"), t("quantity"), t("revenue"), t("cost"), t("margin")]}
        rows={report.products.map((p) => ({
          key: p.id,
          cells: [p.name, number.format(p.quantity), money(p.revenue), money(p.cost), money(p.revenue - p.cost)],
        }))}
        total={[
          t("total"), number.format(report.products.reduce((sum, p) => sum + p.quantity, 0)),
          money(productRevenue), money(productCost), money(productRevenue - productCost),
        ]}
        empty={t("noProducts")}
        download={csv("products")}
      />

      {totals.visits > 0 ? (
        <div className="grid gap-6 md:grid-cols-2">
          {period.from !== period.to ? (
            <section className="card flex min-w-0 flex-col gap-5">
              <h2 className="section-title">{t("byWeekday")}</h2>
              <ColumnChart
                label={t("byWeekday")}
                formatTick={tick}
                columns={weekdayRange(report.weekdays).map((d) => {
                  const name = tWeekdays(String(d.weekday) as "1");
                  return {
                    key: String(d.weekday),
                    // 1 January 2024 was a Monday. Arabic has no shorter form than the full name but the letter.
                    label: day(`2024-01-0${d.weekday}`, { weekday: locale === "ar" ? "narrow" : "short" }),
                    title: name,
                    values: [d.revenue],
                    details: [money(d.revenue), visits(d.visits)],
                  };
                })}
              />
            </section>
          ) : null}
          <section className="card flex min-w-0 flex-col gap-5">
            <h2 className="section-title">{t("byHour")}</h2>
            <ColumnChart
              label={t("byHour")}
              formatTick={tick}
              columns={hours.map((h) => {
                const name = `${String(h.hour).padStart(2, "0")}:00`;
                return { key: name, label: name, title: name, values: [h.revenue], details: [money(h.revenue), visits(h.visits)] };
              })}
            />
          </section>
        </div>
      ) : null}

      <section className="card flex flex-col gap-4" aria-labelledby="report-attendance" data-testid="report-attendance">
        <h2 id="report-attendance" className="section-title">
          {t("attendance")}
        </h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {(["done", "noShow", "cancelled", "unpaid"] as const).map((key) => (
            <div key={key}>
              <dt className="text-sm text-neutral-600">{t(key)}</dt>
              <dd className="text-xl font-semibold">{number.format(attendance[key])}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-neutral-500">{t("attendanceNote")}</p>
      </section>

      <ReportTable
        id="report-clients"
        title={t("byClient")}
        note={t("clientNote", { served: report.clients.served, fresh: report.clients.new })}
        head={[t("client"), t("visits"), t("revenue")]}
        rows={report.topClients.map((c) => ({
          key: c.id,
          cells: [
            <Link key="link" href={`/staff/clients/${c.id}`} className="link">
              {c.name}
            </Link>,
            number.format(c.visits), money(c.revenue),
          ],
        }))}
        empty={t("empty")}
      />
    </main>
  );
}
