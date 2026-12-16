import "server-only";
import { createClient } from "@/lib/supabase/server";

export type WaitingWalkIn = {
  id: string;
  clientName: string;
  clientPhone: string | null;
  barberId: string | null;
  createdAt: Date;
  service: { id: string; name_fr: string; name_ar: string; name_en: string; duration_minutes: number };
};

/** Waiting walk-ins of the shop, first arrived first. Row-level security limits this to staff. */
export async function loadWaitingWalkIns(shopId: string): Promise<WaitingWalkIn[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("walk_ins")
    .select("id, client_name, client_phone, barber_id, created_at, services(id, name_fr, name_ar, name_en, duration_minutes)")
    .eq("shop_id", shopId)
    .eq("status", "waiting")
    .order("created_at");
  if (error) throw error;
  return data.map((w) => ({
    id: w.id,
    clientName: w.client_name,
    clientPhone: w.client_phone,
    barberId: w.barber_id,
    createdAt: new Date(w.created_at),
    service: w.services!,
  }));
}

/** Busy times (bookings, visits, days off) of every barber from now, for the wait estimate. */
export async function loadBusyFromNow(shopId: string, now: Date, hours = 14) {
  const supabase = await createClient();
  const to = new Date(now.getTime() + hours * 3_600_000);
  const { data, error } = await supabase.rpc("busy_intervals", {
    p_shop_id: shopId,
    p_from: now.toISOString(),
    p_to: to.toISOString(),
  });
  if (error) throw error;
  return data.map((b) => ({ barberId: b.barber_id, start: new Date(b.starts_at), end: new Date(b.ends_at) }));
}
