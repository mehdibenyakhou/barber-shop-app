import "server-only";
import { createClient } from "@/lib/supabase/server";

export type AppRole = "owner" | "barber" | "client";

export type CurrentProfile = {
  id: string;
  role: AppRole;
  shopId: string;
  fullName: string;
};

export type ShopSettings = {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  absent_after_days: number;
};

/** Profile of the signed-in user, or null. Reads cookies: call inside <Suspense>. */
export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, shop_id, full_name")
    .eq("id", userId)
    .single();
  if (!profile) return null;
  return { id: profile.id, role: profile.role, shopId: profile.shop_id, fullName: profile.full_name };
}

export async function getShop(shopId: string): Promise<ShopSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shops")
    .select("id, name, currency, timezone, absent_after_days")
    .eq("id", shopId)
    .single();
  if (error) throw error;
  return data;
}
