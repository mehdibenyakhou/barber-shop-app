import { describe, expect, it } from "vitest";
import { checkoutTotals, parseCheckoutForm } from "@/features/checkout/form";

const ID = "50000000-0000-0000-0000-000000000001";
const GEL = "40000000-0000-0000-0000-000000000001";
const OIL = "40000000-0000-0000-0000-000000000002";

describe("checkout form", () => {
  it("reads amounts in the shop currency and the products sold", () => {
    const result = parseCheckoutForm(
      { appointmentId: ID, method: "card", service: "800", tip: "200,50", [`qty:${GEL}`]: "2", [`qty:${OIL}`]: "", "qty:not-an-id": "4" },
      "DZD",
    );
    expect(result).toEqual({
      ok: true,
      value: { appointmentId: ID, method: "card", serviceAmount: 80000, tipAmount: 20050, items: [{ product_id: GEL, quantity: 2 }] },
    });
  });

  it("treats an empty tip as zero and skips products at 0", () => {
    const result = parseCheckoutForm({ appointmentId: ID, method: "cash", service: "0", tip: "", [`qty:${GEL}`]: "0" }, "EUR");
    expect(result.ok && result.value).toMatchObject({ serviceAmount: 0, tipAmount: 0, items: [] });
  });

  it("rejects bad amounts, methods and quantities", () => {
    expect(parseCheckoutForm({ appointmentId: ID, method: "cash", service: "-5" }, "DZD")).toEqual({ ok: false, error: "amount" });
    expect(parseCheckoutForm({ appointmentId: ID, method: "cash", service: "8,001" }, "DZD")).toEqual({ ok: false, error: "amount" });
    expect(parseCheckoutForm({ appointmentId: ID, method: "bitcoin", service: "800" }, "DZD")).toEqual({ ok: false, error: "form" });
    expect(parseCheckoutForm({ appointmentId: ID, method: "cash", service: "800", [`qty:${GEL}`]: "1.5" }, "DZD")).toEqual({ ok: false, error: "form" });
  });

  it("counts products in revenue and keeps the tip apart", () => {
    expect(checkoutTotals(80000, [{ quantity: 2, unitPrice: 70000 }, { quantity: 0, unitPrice: 150000 }], 20000)).toEqual({
      productsAmount: 140000, revenue: 220000, tipAmount: 20000, collected: 240000,
    });
  });
});
