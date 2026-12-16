import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";

export const PAYMENT_METHODS = ["cash", "card", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type CheckoutInput = {
  appointmentId: string;
  method: PaymentMethod;
  serviceAmount: number;
  tipAmount: number;
  items: { product_id: string; quantity: number }[];
};

export type CheckoutFormError = "form" | "amount";

const base = z.object({
  appointmentId: z.guid(),
  method: z.enum(PAYMENT_METHODS),
  service: z.string().trim().min(1).max(20),
  tip: z.string().trim().max(20).optional().default(""),
});

/** Product quantities come as fields named "qty:<product id>"; empty or 0 means not sold. */
const QTY_FIELD = /^qty:([0-9a-f-]{36})$/i;

export function parseCheckoutForm(form: FormData | Record<string, string>, currency: string): { ok: true; value: CheckoutInput } | { ok: false; error: CheckoutFormError } {
  const entries: [string, string][] =
    form instanceof FormData ? [...form.entries()].map(([k, v]) => [k, String(v)]) : Object.entries(form);
  const fields = Object.fromEntries(entries);
  const parsed = base.safeParse(fields);
  if (!parsed.success) return { ok: false, error: "form" };

  const serviceAmount = parseMoneyInput(parsed.data.service, currency);
  const tipAmount = parsed.data.tip === "" ? 0 : parseMoneyInput(parsed.data.tip, currency);
  if (serviceAmount === null || tipAmount === null || serviceAmount < 0 || tipAmount < 0) return { ok: false, error: "amount" };

  const items: CheckoutInput["items"] = [];
  for (const [key, raw] of entries) {
    const match = QTY_FIELD.exec(key);
    if (!match || raw.trim() === "") continue;
    const quantity = Number(raw);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000) return { ok: false, error: "form" };
    if (quantity > 0) items.push({ product_id: match[1]!.toLowerCase(), quantity });
  }
  return { ok: true, value: { appointmentId: parsed.data.appointmentId, method: parsed.data.method, serviceAmount, tipAmount, items } };
}

/** Revenue of a checkout: service + products (the tip is kept apart). */
export function checkoutTotals(serviceAmount: number, items: { quantity: number; unitPrice: number }[], tipAmount: number) {
  const productsAmount = items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  return { productsAmount, revenue: serviceAmount + productsAmount, tipAmount, collected: serviceAmount + productsAmount + tipAmount };
}
