import { addDays } from "@/lib/dates";
import { daysBetween, type DayRange } from "./period";

export type PaymentMethod = "cash" | "card" | "other";
type Named = { id: string; name: string };
type ServiceNames = { name_fr: string; name_ar: string; name_en: string };
type Sales = { visits: number; services: number; products: number; revenue: number; tips: number };

/** What public.sales_report returns. Amounts in minor units; revenue = services + products, without tips. */
export type SalesReport = {
  totals: Sales;
  attendance: { done: number; noShow: number; cancelled: number; unpaid: number; unpaidAmount: number };
  days: (Sales & { day: string })[];
  weekdays: { weekday: number; visits: number; revenue: number }[];
  hours: { hour: number; visits: number; revenue: number }[];
  methods: { method: PaymentMethod; visits: number; revenue: number; tips: number }[];
  barbers: (Named & Sales & { noShows: number })[];
  services: (ServiceNames & { id: string; visits: number; revenue: number })[];
  products: (Named & { quantity: number; revenue: number; cost: number })[];
  clients: { served: number; new: number };
  topClients: (Named & { visits: number; revenue: number })[];
};

/** What public.sales_list returns: one line per payment, at the shop's local time. */
export type SaleLine = ServiceNames & {
  id: string;
  paid_at: string;
  client: string | null;
  barber: string;
  method: PaymentMethod;
  services: number;
  products: number;
  revenue: number;
  tips: number;
  items: string | null;
};

export type TrendPoint = { key: string; services: number; products: number; revenue: number; visits: number };

/** Up to two months are drawn day by day, longer periods month by month ("YYYY-MM"). */
export const isDaily = (range: DayRange) => daysBetween(range.from, range.to) < 62;

/** Sales over time, with an empty point for the days (or months) without any. */
export function trend(days: SalesReport["days"], range: DayRange): TrendPoint[] {
  const keyOf = (day: string) => (isDaily(range) ? day : day.slice(0, 7));
  const points = new Map<string, TrendPoint>();
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    points.set(keyOf(day), { key: keyOf(day), services: 0, products: 0, revenue: 0, visits: 0 });
  }
  for (const d of days) {
    const point = points.get(keyOf(d.day));
    if (!point) continue;
    point.services += d.services;
    point.products += d.products;
    point.revenue += d.revenue;
    point.visits += d.visits;
  }
  return [...points.values()];
}

/** Every hour from the first to the last sale of the period, empty ones included. */
export function hourRange(hours: SalesReport["hours"]): SalesReport["hours"] {
  if (hours.length === 0) return [];
  const byHour = new Map(hours.map((h) => [h.hour, h]));
  const first = Math.min(...byHour.keys());
  const last = Math.max(...byHour.keys());
  return Array.from({ length: last - first + 1 }, (_, i) => byHour.get(first + i) ?? { hour: first + i, visits: 0, revenue: 0 });
}

/** The seven days, Saturday first as in the calendar. */
export function weekdayRange(weekdays: SalesReport["weekdays"]): SalesReport["weekdays"] {
  return [6, 7, 1, 2, 3, 4, 5].map((weekday) => weekdays.find((d) => d.weekday === weekday) ?? { weekday, visits: 0, revenue: 0 });
}

/** Average amount in whole minor units; null without any visit. */
export const average = (total: number, count: number) => (count > 0 ? Math.round(total / count) : null);

/** Change from a period to the next as a ratio (0.12 = +12 %); null when there was nothing before. */
export const change = (now: number, before: number) => (before > 0 ? (now - before) / before : null);

/** Top of a chart: a round number just above the highest value, so the scale reads easily. */
export function niceCeiling(max: number): number {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((step) => step * power).find((top) => top >= max)!;
}
