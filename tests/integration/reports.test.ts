import { beforeAll, describe, expect, it } from "vitest";
import type { SaleLine, SalesReport } from "@/features/reports/report";
import { adminClient, anonClient, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

// A month no other test (nor an earlier run) uses, far in the future.
const YEAR = 2100 + Math.floor(Math.random() * 7000);
const month = (m: number) => ({ p_from: `${YEAR}-0${m}-01`, p_to: `${YEAR}-0${m}-28` });

/** A visit of that day, and its payment when `paid` is given. Times are UTC (Algiers is one hour ahead). */
async function visit(input: { at: string; clientId: string; barber?: string; status?: string; paid?: { at?: string; method?: string; service: number; tip?: number } }) {
  const start = new Date(input.at);
  const { data, error } = await admin.from("appointments").insert({
    shop_id: SHOP, barber_id: input.barber ?? KARIM, service_id: HAIRCUT, client_id: input.clientId, client_name: "Client rapport",
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(), status: input.status ?? "done", price_amount: 80000,
  }).select("id").single();
  if (error) throw error;
  if (!input.paid) return null;
  const payment = await admin.from("payments").insert({
    shop_id: SHOP, appointment_id: data.id, barber_id: input.barber ?? KARIM, method: input.paid.method ?? "cash",
    service_amount: input.paid.service, tip_amount: input.paid.tip ?? 0, created_at: input.paid.at ?? input.at,
  }).select("id").single();
  if (payment.error) throw payment.error;
  return payment.data.id as string;
}

async function client(name: string) {
  const { data, error } = await admin.from("clients").insert({ shop_id: SHOP, full_name: name }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

describe("sales reports", () => {
  let report: SalesReport;
  const name = `=Rapport ${unique()}`;
  let product: string;

  beforeAll(async () => {
    const regular = await client("Habitué");
    const fresh = await client(name);
    product = (await admin.from("products").insert({ shop_id: SHOP, name: `Cire ${unique()}`, price_amount: 70000, cost_amount: 30000 }).select("id").single()).data!.id;

    await visit({ at: `${YEAR}-04-10T10:00:00Z`, clientId: regular, paid: { service: 11111 } }); // the month before
    const sale = await visit({ at: `${YEAR}-05-04T09:00:00Z`, clientId: fresh, paid: { service: 80000, tip: 5000 } });
    const items = await admin.from("payment_items").insert({ payment_id: sale!, shop_id: SHOP, product_id: product, quantity: 2, unit_price_amount: 70000 });
    if (items.error) throw items.error;
    await admin.from("payments").update({ products_amount: 140000 }).eq("id", sale!);
    // 23:30 UTC on the 5th is 00:30 on the 6th in Algiers.
    await visit({ at: `${YEAR}-05-05T23:30:00Z`, clientId: regular, barber: YACINE, paid: { method: "card", service: 50000 } });
    // Visit of April paid in May: a sale of May.
    await visit({ at: `${YEAR}-04-28T09:00:00Z`, clientId: regular, paid: { at: `${YEAR}-05-06T09:00:00Z`, service: 30000 } });
    // 23:00 UTC on 30 April is already 1 May in Algiers; 23:00 UTC on the 28th is the 29th, out of the period.
    await visit({ at: `${YEAR}-04-30T23:00:00Z`, clientId: regular, paid: { service: 1000 } });
    await visit({ at: `${YEAR}-05-28T23:00:00Z`, clientId: regular, paid: { service: 99999 } });
    await visit({ at: `${YEAR}-05-11T09:00:00Z`, clientId: regular }); // done, never paid
    await visit({ at: `${YEAR}-05-12T09:00:00Z`, clientId: regular, status: "no_show" });
    await visit({ at: `${YEAR}-05-13T09:00:00Z`, clientId: regular, status: "cancelled" });
    // The purchase price goes up after the sale: its profit must not move.
    await admin.from("products").update({ cost_amount: 60000 }).eq("id", product);

    const owner = await signedIn(SEED.owner.email);
    const { data, error } = await owner.rpc("sales_report", month(5));
    if (error) throw error;
    report = data as SalesReport;
  });

  it("adds up the sales paid in the period, in the shop's time zone", () => {
    expect(report.totals).toEqual({ visits: 4, services: 161000, products: 140000, revenue: 301000, tips: 5000 });
    expect(report.days.map((d) => [d.day, d.revenue])).toEqual([[`${YEAR}-05-01`, 1000], [`${YEAR}-05-04`, 220000], [`${YEAR}-05-06`, 80000]]);
    expect(report.hours.map((h) => [h.hour, h.visits])).toEqual([[0, 2], [10, 2]]);
    expect(report.methods).toEqual([
      { method: "cash", visits: 3, revenue: 251000, tips: 5000 },
      { method: "card", visits: 1, revenue: 50000, tips: 0 },
    ]);
  });

  it("every breakdown gives the same total", () => {
    const sum = (rows: { revenue: number }[]) => rows.reduce((total, r) => total + r.revenue, 0);
    for (const rows of [report.days, report.weekdays, report.hours, report.methods, report.barbers, report.topClients]) expect(sum(rows)).toBe(301000);
    expect(sum(report.services)).toBe(161000);
    expect(sum(report.products)).toBe(140000);
  });

  it("splits by barber, product and client", () => {
    expect(report.barbers.find((b) => b.id === KARIM)).toMatchObject({ visits: 3, revenue: 251000, tips: 5000, noShows: 1 });
    expect(report.barbers.find((b) => b.id === YACINE)).toMatchObject({ visits: 1, revenue: 50000, noShows: 0 });
    expect(report.products).toEqual([expect.objectContaining({ id: product, quantity: 2, revenue: 140000, cost: 60000 })]);
    expect(report.clients).toEqual({ served: 2, new: 1 });
    expect(report.topClients[0]).toMatchObject({ name, visits: 1, revenue: 220000 });
  });

  it("counts missed, cancelled and unpaid visits", () => {
    expect(report.attendance).toEqual({ done: 4, noShow: 1, cancelled: 1, unpaid: 1, unpaidAmount: 80000 });
  });

  it("lists each sale with its products", async () => {
    const owner = await signedIn(SEED.owner.email);
    const lines = (await owner.rpc("sales_list", month(5))).data as SaleLine[];
    expect(lines.map((l) => l.paid_at)).toEqual([`${YEAR}-05-01 00:00`, `${YEAR}-05-04 10:00`, `${YEAR}-05-06 00:30`, `${YEAR}-05-06 10:00`]);
    expect(lines[1]).toMatchObject({ client: name, barber: "Karim", method: "cash", services: 80000, products: 140000, revenue: 220000, tips: 5000 });
    expect(lines[1]!.items).toMatch(/^2 x Cire /);
  });

  it("answers zeros for a period without sales", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data } = await owner.rpc("sales_report", month(8));
    expect(data).toMatchObject({ totals: { visits: 0, revenue: 0, tips: 0 }, days: [], services: [], topClients: [], clients: { served: 0, new: 0 } });
  });

  it("is closed to barbers, clients, visitors and owners of other shops", async () => {
    const barber = await signedIn(SEED.barber.email);
    const customer = await signedIn("213550000004@phone.invalid");
    for (const fn of ["sales_report", "sales_list"] as const) {
      for (const who of [barber, customer, anonClient()]) {
        const { data, error } = await who.rpc(fn, month(5));
        expect(error?.code).toBe("42501");
        expect(data).toBeNull();
      }
    }

    const slug = `autre-${unique()}`;
    const { data: shop } = await admin.from("shops").insert({ slug, name: "Autre salon" }).select("id").single();
    const email = `${slug}@salon.test`;
    const { data: created, error } = await admin.auth.admin.createUser({
      email, password: "Password123!", email_confirm: true, user_metadata: { shop_slug: slug, full_name: "Autre" },
    });
    if (error) throw error;
    await admin.from("profiles").update({ role: "owner" }).eq("id", created.user.id);
    const other = await signedIn(email);
    expect(shop).not.toBeNull();
    const { data } = await other.rpc("sales_report", month(5));
    expect(data).toMatchObject({ totals: { visits: 0, revenue: 0 }, barbers: [], attendance: { done: 0 } });
    expect((await other.rpc("sales_list", month(5))).data).toEqual([]);
  });

  it("refuses periods that are upside down or too long", async () => {
    const owner = await signedIn(SEED.owner.email);
    for (const [p_from, p_to] of [["2026-02-02", "2026-02-01"], ["2020-01-01", "2026-01-01"]]) {
      expect((await owner.rpc("sales_report", { p_from, p_to })).error?.code).toBe("22023");
    }
  });
});
