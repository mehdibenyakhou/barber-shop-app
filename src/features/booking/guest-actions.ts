"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { giveBackAttempt, takeGuestBookingAttempt } from "@/features/auth/attempts";
import { looksLikeRobot } from "@/features/auth/human-check";
import { visitorKey } from "@/features/auth/visitor";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { guestKey, guestSchema, hashGuestKey, newGuestKey } from "./guest";

export type GuestState = { error?: "phone" | "form" | "refused"; name?: string; phone?: string };

/**
 * Books with a name and a phone number, without an account. "refused" covers every limit with one
 * message, so the page never says whether a number is known to the shop.
 */
export async function bookAsGuestAction(_prev: GuestState, formData: FormData): Promise<GuestState> {
  const typed = { name: String(formData.get("name") ?? ""), phone: String(formData.get("phone") ?? "") };
  const parsed = guestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ...typed, error: parsed.error.issues.some((i) => i.path[0] === "phone") ? "phone" : "form" };
  }
  const { locale, serviceId, barber, startsAt, day, name, phone } = parsed.data;

  const admin = createAdminClient();
  const attempt = await takeGuestBookingAttempt(admin, visitorKey(await headers()), phone);
  if (!attempt.allowed || (await looksLikeRobot())) return { ...typed, error: "refused" };

  const key = newGuestKey();
  const { error } = await admin.rpc("book_guest_appointment", {
    p_shop_slug: publicEnv().NEXT_PUBLIC_SHOP_SLUG,
    p_service_id: serviceId,
    // null = any barber (generated types cannot express a nullable SQL argument).
    p_barber_id: (barber === "any" ? null : barber) as string,
    p_starts_at: startsAt,
    p_name: name,
    p_phone: phone,
    p_key_hash: hashGuestKey(key),
  });
  if (error?.code === "P0011" || error?.code === "P0012") return { ...typed, error: "refused" };
  if (error) {
    await giveBackAttempt(admin, attempt); // a time taken meanwhile is not their fault
    const reason = error.code === "23P01" ? "taken" : "unavailable";
    redirect(`/${locale}/book?service=${serviceId}&barber=${barber}&day=${day}&error=${reason}`);
  }
  redirect(`/${locale}/book/guest/${key}`);
}

const cancelSchema = z.object({ locale: z.enum(["fr", "ar", "en"]), key: guestKey });

/** Cancels from the private link. The database refuses it after the shop's cutoff. */
export async function cancelGuestAction(formData: FormData): Promise<void> {
  const parsed = cancelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, key } = parsed.data;
  const { error } = await createAdminClient().rpc("cancel_guest_appointment", { p_key_hash: hashGuestKey(key) });
  redirect(`/${locale}/book/guest/${key}${error ? `?error=${error.code === "P0010" ? "too_late" : "failed"}` : ""}`);
}
