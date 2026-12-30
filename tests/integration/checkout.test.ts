import { describe, expect, it } from "vitest";
import { adminClient, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

/** A random Tuesday half-hour (10:00-12:30 Algiers) between 2062 and 2069, so runs don't collide. */
function randomSlot(): string {
  const base = Date.UTC(2062, 0, 3, 9, 0); // Tuesday 3 Jan 2062, 10:00 Algiers
  const week = Math.floor(Math.random() * 400);
  const halfHour = Math.floor(Math.random() * 6);
  return new Date(base + week * 7 * 86_400_000 + halfHour * 30 * 60_000).toISOString();
}

async function bookedVisit(barberId = KARIM) {
  const owner = await signedIn(SEED.owner.email);
  // Two visits can draw the same random time: draw again.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: barberId, p_starts_at: randomSlot(), p_client_name: "Client caisse", p_client_phone: null,
    });
    if (!error) return data as string;
    if (error.code !== "23P01") throw error;
  }
  throw new Error("no free random time");
}

async function productWithStock(quantity: number, price = 70000) {
  const { data } = await admin
    .from("products")
    .insert({ shop_id: SHOP, name: `Gel ${unique()}`, price_amount: price, cost_amount: 30000 })
    .select("id")
    .single();
  if (quantity > 0) {
    await admin.from("stock_movements").insert({ shop_id: SHOP, product_id: data!.id, delta: quantity, reason: "restock" });
  }
  return data!.id as string;
}

const stock = async (id: string) => (await admin.from("products").select("quantity").eq("id", id).single()).data!.quantity;
const status = async (id: string) => (await admin.from("appointments").select("status").eq("id", id).single()).data!.status;

describe("checkout", () => {
  it("records payment, product sales and tip, lowers stock and closes the visit in one go", async () => {
    const visit = await bookedVisit();
    const gel = await productWithStock(5, 70000);
    const oil = await productWithStock(2, 150000);
    const owner = await signedIn(SEED.owner.email);

    const { data: paymentId, error } = await owner.rpc("checkout_visit", {
      p_appointment_id: visit, p_method: "cash", p_service_amount: 80000, p_tip_amount: 20000,
      p_items: [{ product_id: gel, quantity: 2 }, { product_id: oil, quantity: 1 }],
    });
    expect(error).toBeNull();

    const payment = (await admin.from("payments").select("*").eq("id", paymentId!).single()).data!;
    expect(payment).toMatchObject({
      method: "cash", service_amount: 80000, products_amount: 290000, total_amount: 370000, tip_amount: 20000, barber_id: KARIM,
    });
    const lines = (await admin.from("payment_items").select("quantity, line_amount").eq("payment_id", paymentId!)).data!;
    expect(lines.reduce((s, l) => s + l.line_amount, 0)).toBe(290000);
    expect(await stock(gel)).toBe(3);
    expect(await stock(oil)).toBe(1);
    expect(await status(visit)).toBe("done");

    // The barber sees that their visit is paid; a second checkout of the same visit is refused.
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.from("payments").select("id").eq("id", paymentId!)).data).toHaveLength(1);
    const again = await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "cash", p_service_amount: 80000 });
    expect(again.error?.code).toBe("23505");
  });

  it("saves nothing when a part fails (not enough stock)", async () => {
    const visit = await bookedVisit();
    const gel = await productWithStock(3);
    const empty = await productWithStock(1);
    const owner = await signedIn(SEED.owner.email);

    const { error } = await owner.rpc("checkout_visit", {
      p_appointment_id: visit, p_method: "card", p_service_amount: 80000,
      p_items: [{ product_id: gel, quantity: 2 }, { product_id: empty, quantity: 2 }],
    });
    expect(error?.code).toBe("23514");
    expect((await admin.from("payments").select("id").eq("appointment_id", visit)).data).toHaveLength(0);
    expect(await stock(gel)).toBe(3); // the first line was rolled back too
    expect(await stock(empty)).toBe(1);
    expect((await admin.from("stock_movements").select("id").eq("appointment_id", visit)).data).toHaveLength(0);
    expect(await status(visit)).toBe("booked");
  });

  it("only the owner checks out, not even the visit's own barber; other barbers see nothing", async () => {
    const visit = await bookedVisit(KARIM);
    const yacine = await signedIn(SEED.barber2.email);
    for (const barber of [yacine, await signedIn(SEED.barber.email)]) {
      const denied = await barber.rpc("checkout_visit", { p_appointment_id: visit, p_method: "cash", p_service_amount: 80000 });
      expect(denied.error?.code).toBe("42501");
    }

    const owner = await signedIn(SEED.owner.email);
    const { data: paymentId, error } = await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "other", p_service_amount: 0 });
    expect(error).toBeNull();
    expect((await yacine.from("payments").select("id").eq("id", paymentId!)).data).toHaveLength(0);
    expect((await owner.from("payments").select("id").eq("id", paymentId!)).data).toHaveLength(1);
  });

  it("refuses cancelled visits, negative amounts and unknown products", async () => {
    const owner = await signedIn(SEED.owner.email);
    const cancelled = await bookedVisit(YACINE);
    await owner.rpc("cancel_appointment", { p_appointment_id: cancelled });
    expect((await owner.rpc("checkout_visit", { p_appointment_id: cancelled, p_method: "cash", p_service_amount: 1 })).error?.code).toBe("22023");

    const visit = await bookedVisit(YACINE);
    expect((await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "cash", p_service_amount: -1 })).error?.code).toBe("22023");
    expect((await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "cash", p_service_amount: 1, p_tip_amount: -5 })).error?.code).toBe("22023");
    const unknown = await owner.rpc("checkout_visit", {
      p_appointment_id: visit, p_method: "cash", p_service_amount: 1,
      p_items: [{ product_id: "40000000-0000-0000-0000-0000000000ff", quantity: 1 }],
    });
    expect(unknown.error?.code).toBe("22023");
    expect(await status(visit)).toBe("booked");
  });
});

describe("paid visits", () => {
  it("can't be put back to booked or marked no-show", async () => {
    const visit = await bookedVisit(YACINE);
    const owner = await signedIn(SEED.owner.email);
    await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "cash", p_service_amount: 80000 });
    for (const next of ["booked", "no_show"] as const) {
      const { error } = await owner.rpc("set_appointment_status", { p_appointment_id: visit, p_status: next });
      expect(error?.code).toBe("22023");
    }
    expect(await status(visit)).toBe("done");
  });

  it("a visit the barber marked done can still be checked out by the owner", async () => {
    const visit = await bookedVisit(KARIM);
    const karim = await signedIn(SEED.barber.email);
    await karim.rpc("set_appointment_status", { p_appointment_id: visit, p_status: "done" });
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.rpc("checkout_visit", { p_appointment_id: visit, p_method: "card", p_service_amount: 80000 });
    expect(error).toBeNull();
  });
});
