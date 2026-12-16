import { z } from "zod";

const locale = z.enum(["fr", "ar", "en"]);

export const productFormSchema = z.object({
  id: z.guid().optional(),
  locale,
  name: z.string().trim().min(1).max(80),
  cost: z.string().trim().max(20).optional().default(""),
  price: z.string().trim().min(1).max(20),
  lowStockThreshold: z.coerce.number().int().min(0).max(100_000),
  /** Only when adding a product: the stock on the shelf today. */
  initialQuantity: z.coerce.number().int().min(0).max(100_000).optional(),
});

export const stockFormSchema = z.object({
  locale,
  productId: z.guid(),
  /** Signed number of units: +12 after a delivery, -2 after counting the shelf. */
  delta: z.coerce.number().int().min(-100_000).max(100_000).refine((n) => n !== 0),
  reason: z.enum(["restock", "adjustment"]),
  note: z.string().trim().max(200).optional().default(""),
});

export type ProductRow = {
  id: string;
  name: string;
  cost_amount: number;
  price_amount: number;
  low_stock_threshold: number;
  quantity: number;
  active: boolean;
};

/** A product is low on stock once its quantity reaches the threshold (a threshold of 0 alerts only when empty). */
export function isLowStock(product: Pick<ProductRow, "quantity" | "low_stock_threshold">): boolean {
  return product.quantity <= product.low_stock_threshold;
}
