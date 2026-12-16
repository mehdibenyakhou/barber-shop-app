"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { parseMoneyInput } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { productFormSchema, stockFormSchema } from "./schemas";

export type ProductActionState = {
  ok?: boolean;
  error?: "invalid_form" | "invalid_price" | "forbidden" | "stock_below_zero" | "unexpected";
};

async function requireOwner() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "owner") return null;
  return profile;
}

export async function saveProductAction(_prev: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = productFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };

  const shop = await getShop(owner.shopId);
  const price = parseMoneyInput(parsed.data.price, shop.currency);
  const cost = parsed.data.cost === "" ? 0 : parseMoneyInput(parsed.data.cost, shop.currency);
  if (price === null || cost === null) return { error: "invalid_price" };

  const row = {
    name: parsed.data.name,
    cost_amount: cost,
    price_amount: price,
    low_stock_threshold: parsed.data.lowStockThreshold,
  };
  const supabase = await createClient();
  if (parsed.data.id) {
    const { error } = await supabase.from("products").update(row).eq("id", parsed.data.id);
    if (error) return { error: "unexpected" };
  } else {
    const { data, error } = await supabase
      .from("products")
      .insert({ ...row, shop_id: owner.shopId })
      .select("id")
      .single();
    if (error) return { error: "unexpected" };
    const initial = parsed.data.initialQuantity ?? 0;
    if (initial > 0) {
      const { error: stockError } = await supabase.rpc("adjust_stock", {
        p_product_id: data.id, p_delta: initial, p_reason: "restock", p_note: "Stock initial",
      });
      if (stockError) return { error: "unexpected" };
    }
  }
  revalidatePath(`/${parsed.data.locale}/owner/products`);
  return { ok: true };
}

export async function adjustStockAction(_prev: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = stockFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };
  if (parsed.data.reason === "restock" && parsed.data.delta < 0) return { error: "invalid_form" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_product_id: parsed.data.productId,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note || undefined,
  });
  if (error) return { error: error.code === "23514" ? "stock_below_zero" : "unexpected" };
  revalidatePath(`/${parsed.data.locale}/owner/products`);
  return { ok: true };
}

const toggleSchema = z.object({ id: z.guid(), active: z.enum(["true", "false"]), locale: z.enum(["fr", "ar", "en"]) });

export async function toggleProductAction(formData: FormData): Promise<void> {
  const owner = await requireOwner();
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!owner || !parsed.success) return;
  const supabase = await createClient();
  await supabase.from("products").update({ active: parsed.data.active === "true" }).eq("id", parsed.data.id);
  revalidatePath(`/${parsed.data.locale}/owner/products`);
}
