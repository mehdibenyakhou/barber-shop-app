"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const locale = z.enum(["fr", "ar", "en"]);

/** Database error codes that the booking page explains; any other one means "unavailable". */
const REASONS: Record<string, string> = { "23P01": "taken", P0011: "limit", P0012: "changes" };
const reasonFor = (code = "") => REASONS[code] ?? "unavailable";

const bookSchema = z.object({
  locale,
  serviceId: z.guid(),
  barber: z.union([z.literal("any"), z.guid()]),
  startsAt: z.iso.datetime(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // Set when moving an existing appointment instead of booking a new one.
  reschedule: z.guid().optional(),
});

/**
 * Confirms a booking, or moves an existing one to the chosen time.
 * If the slot was taken meanwhile, goes back to fresh slots with a message.
 */
export async function bookAction(formData: FormData): Promise<void> {
  const parsed = bookSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, serviceId, barber, startsAt, day, reschedule } = parsed.data;
  const back =
    `/${locale}/book?service=${serviceId}&barber=${barber}&day=${day}` + (reschedule ? `&reschedule=${reschedule}` : "");

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) {
    // Back to the confirmation step, with the chosen time.
    redirect(`/${locale}/login?next=${encodeURIComponent(`${back}&time=${startsAt}`)}`);
  }

  if (reschedule) {
    const { error } = await supabase.rpc("reschedule_appointment", { p_appointment_id: reschedule, p_starts_at: startsAt });
    if (error?.code === "P0010") redirect(`/${locale}/my-bookings?error=too_late`);
    if (error) redirect(`${back}&error=${reasonFor(error.code)}`);
    redirect(`/${locale}/my-bookings?done=rescheduled`);
  }

  const { data: id, error } = await supabase.rpc("book_appointment", {
    p_service_id: serviceId,
    // null = any barber (generated types cannot express a nullable SQL argument).
    p_barber_id: (barber === "any" ? null : barber) as string,
    p_starts_at: startsAt,
  });
  if (error || !id) redirect(`${back}&error=${reasonFor(error?.code)}`);
  redirect(`/${locale}/book/confirmed?id=${id}`);
}

const cancelSchema = z.object({ locale, id: z.guid() });

/** Cancels one of the client's appointments. The database refuses it after the shop's cutoff. */
export async function cancelBookingAction(formData: FormData): Promise<void> {
  const parsed = cancelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, id } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_appointment", { p_appointment_id: id });
  if (error) redirect(`/${locale}/my-bookings?error=${error.code === "P0010" ? "too_late" : "failed"}`);
  redirect(`/${locale}/my-bookings?done=cancelled`);
}
