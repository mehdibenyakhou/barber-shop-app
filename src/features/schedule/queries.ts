import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, parseShopDateTime } from "@/lib/dates";

export type ScheduleAppointment = {
  id: string;
  barberId: string;
  startsAt: Date;
  endsAt: Date;
  status: "booked" | "done" | "cancelled" | "no_show";
  priceAmount: number;
  service: { name_fr: string; name_ar: string; name_en: string } | null;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  online: boolean;
  hasAccount: boolean;
  /** A payment was recorded at checkout (T15). */
  paid: boolean;
  /** The client said yes on the phone, or the staff booked it with them. */
  confirmed: { at: Date; byName: string | null } | null;
};

/**
 * Appointments of [firstDay, firstDay + days) in the shop time zone.
 * Row-level security already limits a barber to their own appointments.
 */
export async function loadSchedule(params: { timeZone: string; firstDay: string; days: number; barberIds: string[] }) {
  const supabase = await createClient();
  const from = parseShopDateTime(params.firstDay, "00:00", params.timeZone);
  const to = parseShopDateTime(addDays(params.firstDay, params.days), "00:00", params.timeZone);
  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id, client_id, barber_id, starts_at, ends_at, status, price_amount, client_name, client_phone, client_profile_id, services(name_fr, name_ar, name_en), client:profiles!appointments_client_profile_id_fkey(full_name, phone), payments(id), confirmed_at, confirmer:profiles!appointments_confirmed_by_fkey(full_name)",
    )
    .in("barber_id", params.barberIds)
    .gte("starts_at", from.toISOString())
    .lt("starts_at", to.toISOString())
    .order("starts_at");
  if (error) throw error;
  return data.map(
    (a): ScheduleAppointment => ({
      id: a.id,
      barberId: a.barber_id,
      startsAt: new Date(a.starts_at),
      endsAt: new Date(a.ends_at),
      status: a.status,
      priceAmount: a.price_amount,
      service: a.services,
      clientId: a.client_id,
      clientName: a.client?.full_name ?? a.client_name ?? "",
      clientPhone: a.client?.phone ?? a.client_phone,
      hasAccount: a.client_profile_id !== null,
      online: a.client_profile_id !== null && a.client_name === null,
      paid: Array.isArray(a.payments) ? a.payments.length > 0 : a.payments !== null,
      confirmed: a.confirmed_at ? { at: new Date(a.confirmed_at), byName: a.confirmer?.full_name ?? null } : null,
    }),
  );
}

/** Active barbers the signed-in staff member may see: all for the owner, their own for a barber. */
export async function loadVisibleBarbers(profile: { id: string; role: string; shopId: string }) {
  const supabase = await createClient();
  let query = supabase
    .from("barbers")
    .select("id, display_name")
    .eq("shop_id", profile.shopId)
    .eq("active", true)
    .order("sort_order")
    .order("created_at");
  if (profile.role !== "owner") query = query.eq("profile_id", profile.id);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
