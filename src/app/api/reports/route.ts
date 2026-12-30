import { getTranslations } from "next-intl/server";
import { connection, NextResponse, type NextRequest } from "next/server";
import { serviceName } from "@/features/catalogue/schemas";
import { EXPORTS, toCsv, type Cell, type ExportName } from "@/features/reports/csv";
import { isValidRange, type DayRange } from "@/features/reports/period";
import { loadReport, loadSales } from "@/features/reports/queries";
import type { Locale } from "@/i18n/routing";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { isLocale } from "@/lib/shop-locale";

const amount = (value: number): Cell => ({ amount: value });

async function rowsOf(name: ExportName, range: DayRange, locale: Locale): Promise<Cell[][]> {
  const t = await getTranslations({ locale, namespace: "Owner.reports" });
  const sales = [t("services"), t("productsSold"), t("revenue"), t("tips")];
  if (name === "sales") {
    const lines = await loadSales(range);
    return [
      [t("date"), t("time"), t("client"), t("barber"), t("service"), t("productDetails"), t("method"), ...sales],
      ...lines.map((s): Cell[] => [
        s.paid_at.slice(0, 10), s.paid_at.slice(11), s.client ?? "", s.barber, serviceName(s, locale), s.items ?? "", t(`methods.${s.method}`),
        amount(s.services), amount(s.products), amount(s.revenue), amount(s.tips),
      ]),
    ];
  }
  const report = await loadReport(range);
  switch (name) {
    case "days":
      return [
        [t("date"), t("visits"), ...sales],
        ...report.days.map((d): Cell[] => [d.day, d.visits, amount(d.services), amount(d.products), amount(d.revenue), amount(d.tips)]),
      ];
    case "barbers":
      return [
        [t("barber"), t("visits"), ...sales, t("noShow")],
        ...report.barbers.map((b): Cell[] => [b.name, b.visits, amount(b.services), amount(b.products), amount(b.revenue), amount(b.tips), b.noShows]),
      ];
    case "services":
      return [
        [t("service"), t("visits"), t("revenue")],
        ...report.services.map((s): Cell[] => [serviceName(s, locale), s.visits, amount(s.revenue)]),
      ];
    case "products":
      return [
        [t("product"), t("quantity"), t("revenue"), t("cost"), t("margin")],
        ...report.products.map((p): Cell[] => [p.name, p.quantity, amount(p.revenue), amount(p.cost), amount(p.revenue - p.cost)]),
      ];
  }
}

/** Downloads one table of the reports page as a CSV file. */
export async function GET(request: NextRequest) {
  await connection(); // never prerender: private figures
  const search = request.nextUrl.searchParams;
  const lang = search.get("lang");
  const locale = isLocale(lang) ? lang : "fr";
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") return NextResponse.redirect(new URL(`/${locale}/login`, request.url));

  const name = EXPORTS.find((e) => e === search.get("table"));
  const from = search.get("from") ?? "";
  const to = search.get("to") ?? "";
  if (!name || !isValidRange(from, to)) return new NextResponse(null, { status: 400 });

  const [shop, rows] = await Promise.all([getShop(profile.shopId), rowsOf(name, { from, to }, locale)]);
  return new NextResponse(toCsv(rows, locale, shop.currency), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${from}-${to}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
