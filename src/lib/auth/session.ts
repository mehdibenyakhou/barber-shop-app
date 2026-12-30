import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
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
  booking_days_ahead: number;
};

/**
 * Profile of the signed-in user, or null. Reads cookies: call inside <Suspense>.
 * Read once per page, however many parts of it ask.
 */
export const getCurrentProfile = cache(async (): Promise<CurrentProfile | null> => {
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
});

/**
 * The signed-in person when their role is allowed, otherwise the login page.
 * Every staff and owner page calls this itself: a layout is not rendered again when
 * moving between its pages, so it does not notice a session that ended meanwhile.
 */
async function requireRole(...roles: AppRole[]): Promise<CurrentProfile> {
  const profile = await getCurrentProfile();
  if (!profile || !roles.includes(profile.role)) return redirect({ href: "/login", locale: await getLocale() });
  return profile;
}
export const requireStaff = () => requireRole("owner", "barber");
export const requireOwner = () => requireRole("owner");

export const getShop = cache(async (shopId: string): Promise<ShopSettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shops")
    .select("id, name, currency, timezone, absent_after_days, booking_days_ahead")
    .eq("id", shopId)
    .single();
  if (error) throw error;
  return data;
});
