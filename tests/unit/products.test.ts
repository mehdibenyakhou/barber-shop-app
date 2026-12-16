import { describe, expect, it } from "vitest";
import { isLowStock, productFormSchema, stockFormSchema } from "@/features/products/schemas";

describe("products", () => {
  it("flags low stock at or under the threshold", () => {
    expect(isLowStock({ quantity: 3, low_stock_threshold: 3 })).toBe(true);
    expect(isLowStock({ quantity: 4, low_stock_threshold: 3 })).toBe(false);
    expect(isLowStock({ quantity: 0, low_stock_threshold: 0 })).toBe(true);
  });

  it("accepts a product form and rejects a negative threshold", () => {
    const base = { locale: "fr", name: " Gel ", price: "700", lowStockThreshold: "5" };
    expect(productFormSchema.parse(base)).toMatchObject({ name: "Gel", cost: "", lowStockThreshold: 5 });
    expect(productFormSchema.safeParse({ ...base, lowStockThreshold: "-1" }).success).toBe(false);
  });

  it("needs a non-zero whole number of units for a movement", () => {
    const base = { locale: "fr", productId: "40000000-0000-0000-0000-000000000001", reason: "adjustment" };
    expect(stockFormSchema.parse({ ...base, delta: "-2" }).delta).toBe(-2);
    expect(stockFormSchema.safeParse({ ...base, delta: "0" }).success).toBe(false);
    expect(stockFormSchema.safeParse({ ...base, delta: "1.5" }).success).toBe(false);
    expect(stockFormSchema.safeParse({ ...base, delta: "3", reason: "sale" }).success).toBe(false);
  });
});
