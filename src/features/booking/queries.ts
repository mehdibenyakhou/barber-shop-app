import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, addMinutes, parseShopDateTime, shopDayKey } from "@/lib/dates";
import { publicEnv } from "@/lib/env";
import { calendarDay, type CalendarDay } from "./calendar";
import { computeSlots, isoWeekday, type BarberAvailability, type Slot } from "./slots";

export type BookingShop = { id: string; name: string; currency: string; timezone: string; cancelCutoffMinutes: number; bookingDaysAhead: number };
export type BookingService = { id: string; name_fr: string; name_ar: string; name_en: string; duration_minutes: number; price_amount: number };
export type BookingBarber = { id: string; display_name: string };

/** Public data of the shop configured for this deployment. */
export async function loadBookingCatalogue() {
  const supabase = await createClient();
  const { data: shop, error } = await supabase
    .from("shops")
    .select("id, name, currency, timezone, cancel_cutoff_minutes, booking_days_ahead")
    .eq("slug", publicEnv().NEXT_PUBLIC_SHOP_SLUG)
    .single();
  if (error) throw error;

  const [{ data: services }, { data: barbers }, { data: prices }] = await Promise.all([
    supabase.from("services").select("id, name_fr, name_ar, name_en, duration_minutes, price_amount").eq("shop_id", shop.id).eq("active", true).order("sort_order"),
    supabase.from("barbers").select("id, display_name").eq("shop_id", shop.id).eq("active", true).order("sort_order").order("created_at"),
    supabase.from("barber_service_prices").select("barber_id, service_id, price_amount").eq("shop_id", shop.id),
  ]);

  return {
    shop: {
      id: shop.id,
      name: shop.name,
      currency: shop.currency,
      timezone: shop.timezone,
      cancelCutoffMinutes: shop.cancel_cutoff_minutes,
      bookingDaysAhead: shop.booking_days_ahead,
    } satisfies BookingShop,
    services: (services ?? []) as BookingService[],
    barbers: (barbers ?? []) as BookingBarber[],
    prices: prices ?? [],
  };
}

/** Free slots of one day for the chosen barber, or all barbers ("any"). */
export async function loadDaySlots(params: {
  shop: BookingShop;
  day: string;
  durationMinutes: number;
  barberIds: string[];
  now: Date;
}): Promise<Slot[]> {
  const supabase = await createClient();
  const dayStart = parseShopDateTime(params.day, "00:00", params.shop.timezone);
  const dayEnd = addMinutes(dayStart, 24 * 60 + 120); // margin for DST days

  const [{ data: hours }, { data: busy, error }] = await Promise.all([
    supabase
      .from("working_hours")
      .select("barber_id, start_minute, end_minute")
      .in("barber_id", params.barberIds)
      .eq("weekday", isoWeekday(params.day)),
    supabase.rpc("busy_intervals", {
      p_shop_id: params.shop.id,
      p_from: dayStart.toISOString(),
      p_to: dayEnd.toISOString(),
    }),
  ]);
  if (error) throw error;

  const barbers: BarberAvailability[] = params.barberIds.map((barberId) => ({
    barberId,
    periods: (hours ?? []).filter((h) => h.barber_id === barberId).map((h) => ({ start: h.start_minute, end: h.end_minute })),
    timeOff: [],
    bookings: (busy ?? [])
      .filter((b) => b.barber_id === barberId)
      .map((b) => ({ start: new Date(b.starts_at), end: new Date(b.ends_at) })),
  }));

  return computeSlots({
    day: params.day,
    timeZone: params.shop.timezone,
    durationMinutes: params.durationMinutes,
    now: params.now,
    barbers,
    stepMinutes: 15,
  });
}

/** The calendar of some barbers over some days: every barber of every day, in that order. */
export async function loadCalendar(params: {
  shop: { id: string; timezone: string };
  days: string[];
  barberIds: string[];
  durationMinutes: number;
  now: Date;
}): Promise<CalendarDay[]> {
  const supabase = await createClient();
  const { shop, days, barberIds, durationMinutes, now } = params;
  const [hours, busy] = await Promise.all([
    supabase.from("working_hours").select("barber_id, weekday, start_minute, end_minute").in("barber_id", barberIds),
    supabase
      .rpc("busy_intervals", {
        p_shop_id: shop.id,
        p_from: parseShopDateTime(days[0]!, "00:00", shop.timezone).toISOString(),
        p_to: parseShopDateTime(addDays(days.at(-1)!, 1), "00:00", shop.timezone).toISOString(),
      })
      .in("barber_id", barberIds),
  ]);
  if (hours.error) throw hours.error;
  if (busy.error) throw busy.error;
  const intervals = busy.data.map((b) => ({
    barberId: b.barber_id,
    start: new Date(b.starts_at),
    end: new Date(b.ends_at),
    dayOff: b.day_off,
  }));
  return days.flatMap((day) =>
    barberIds.map((barberId) =>
      calendarDay({
        barberId,
        day,
        timeZone: shop.timezone,
        durationMinutes,
        now,
        periods: hours.data
          .filter((h) => h.barber_id === barberId && h.weekday === isoWeekday(day))
          .map((h) => ({ start: h.start_minute, end: h.end_minute })),
        busy: intervals.filter((b) => b.barberId === barberId),
      }),
    ),
  );
}

/** The next `count` calendar days in the shop time zone, starting today. */
export function nextDays(now: Date, timeZone: string, count: number): string[] {
  const days: string[] = [];
  for (let i = 0; days.length < count && i < count + 2; i++) {
    const key = shopDayKey(addMinutes(now, i * 24 * 60), timeZone);
    if (!days.includes(key)) days.push(key);
  }
  return days;
}

/** One active appointment of the signed-in client, to move it. Undefined if not theirs or not active. */
export async function loadOwnBooking(id: string) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  const { data } = await supabase
    .from("appointments")
    .select("id, service_id, barber_id")
    .eq("id", id)
    .eq("client_profile_id", userId)
    .eq("status", "booked")
    .maybeSingle();
  return data ?? undefined;
}

/** The signed-in client's appointments, newest first, with what the list needs. */
export async function loadMyBookings(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select("id, shop_id, starts_at, status, price_amount, service_id, barber_id, services(name_fr, name_ar, name_en), barbers(display_name)")
    .eq("client_profile_id", userId)
    .order("starts_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
}
