import { describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const admin = adminClient();

async function newProduct(owner: Awaited<ReturnType<typeof signedIn>>) {
  const { data, error } = await owner
    .from("products")
    .insert({ shop_id: SHOP, name: `Cire ${unique()}`.slice(0, 80), cost_amount: 30000, price_amount: 60000, low_stock_threshold: 2 })
    .select("id, quantity")
    .single();
  if (error) throw error;
  return data;
}

async function quantityAndSum(productId: string) {
  const product = (await admin.from("products").select("quantity").eq("id", productId).single()).data!;
  const moves = (await admin.from("stock_movements").select("delta").eq("product_id", productId)).data!;
  return { quantity: product.quantity, sum: moves.reduce((s, m) => s + m.delta, 0) };
}

describe("products and stock", () => {
  it("the stock quantity always equals the sum of its movements", async () => {
    const owner = await signedIn(SEED.owner.email);
    const product = await newProduct(owner);
    expect(product.quantity).toBe(0);

    const steps: [number, "restock" | "adjustment"][] = [[10, "restock"], [-3, "adjustment"], [5, "restock"], [-12, "adjustment"]];
    for (const [delta, reason] of steps) {
      const { error } = await owner.rpc("adjust_stock", { p_product_id: product.id, p_delta: delta, p_reason: reason });
      expect(error).toBeNull();
      const { quantity, sum } = await quantityAndSum(product.id);
      expect(quantity).toBe(sum);
    }
    expect((await quantityAndSum(product.id)).quantity).toBe(0);
  });

  it("stock never goes below zero", async () => {
    const owner = await signedIn(SEED.owner.email);
    const product = await newProduct(owner);
    await owner.rpc("adjust_stock", { p_product_id: product.id, p_delta: 2, p_reason: "restock" });

    const tooMuch = await owner.rpc("adjust_stock", { p_product_id: product.id, p_delta: -3, p_reason: "adjustment" });
    expect(tooMuch.error?.code).toBe("23514");
    // Even a movement written directly (as checkout will, T15) can't overdraw the shelf.
    const sale = await admin.from("stock_movements").insert({ shop_id: SHOP, product_id: product.id, delta: -3, reason: "sale" });
    expect(sale.error?.code).toBe("23514");
    expect(await quantityAndSum(product.id)).toEqual({ quantity: 2, sum: 2 });
  });

  it("the quantity can't be edited directly, only through movements", async () => {
    const owner = await signedIn(SEED.owner.email);
    const product = await newProduct(owner);
    const direct = await owner.from("products").update({ quantity: 50 }).eq("id", product.id);
    expect(direct.error).not.toBeNull();
    const movement = await owner.from("stock_movements").insert({ shop_id: SHOP, product_id: product.id, delta: 50, reason: "restock" });
    expect(movement.error).not.toBeNull();
    expect((await quantityAndSum(product.id)).quantity).toBe(0);

    // Price edits still work.
    const { error } = await owner.from("products").update({ price_amount: 65000 }).eq("id", product.id);
    expect(error).toBeNull();
  });

  it("barbers read products but cannot change them or the stock; clients see nothing", async () => {
    const owner = await signedIn(SEED.owner.email);
    const product = await newProduct(owner);

    const karim = await signedIn(SEED.barber.email);
    expect((await karim.from("products").select("id").eq("id", product.id)).data).toHaveLength(1);
    const adjust = await karim.rpc("adjust_stock", { p_product_id: product.id, p_delta: 5, p_reason: "restock" });
    expect(adjust.error?.code).toBe("42501");
    await karim.from("products").update({ price_amount: 1 }).eq("id", product.id);
    expect((await admin.from("products").select("price_amount").eq("id", product.id).single()).data!.price_amount).toBe(60000);

    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client stock", phone: randomPhone(), password: "Password123!", email: undefined },
    });
    expect((await client.from("products").select("id")).data ?? []).toHaveLength(0);
    expect((await client.from("stock_movements").select("id")).data ?? []).toHaveLength(0);
    expect((await anonClient().from("products").select("id")).data ?? []).toHaveLength(0);
  });

  it("a restock must add units and a sale can't be recorded by hand", async () => {
    const owner = await signedIn(SEED.owner.email);
    const product = await newProduct(owner);
    const negativeRestock = await owner.rpc("adjust_stock", { p_product_id: product.id, p_delta: -1, p_reason: "restock" });
    expect(negativeRestock.error).not.toBeNull();
    const sale = await owner.rpc("adjust_stock", { p_product_id: product.id, p_delta: -1, p_reason: "sale" });
    expect(sale.error?.code).toBe("22023");
  });
});
