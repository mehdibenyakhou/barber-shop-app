"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resetPasswordForShopUser } from "@/features/auth/service";
import { phoneAuthEmail } from "@/lib/auth/identifier";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { addMinutes, parseShopDateTime } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parsePeriods } from "./hours";
import { createBarberSchema, hoursSchema, priceOverrideSchema, resetPasswordSchema, timeOffSchema } from "./schemas";

export type StaffActionState = {
  ok?: boolean;
  error?:
    | "invalid_form"
    | "invalid_phone"
    | "invalid_email"
    | "password_too_short"
    | "invalid_hours"
    | "invalid_price"
    | "account_exists"
    | "forbidden"
    | "unexpected";
};

async function requireOwner() {
  const profile = await getCurrentProfile();
  return profile?.role === "owner" ? profile : null;
}

function barberPath(locale: string, barberId?: string) {
  return barberId ? `/${locale}/owner/barbers/${barberId}` : `/${locale}/owner/barbers`;
}

/** Adds a barber. With a phone or email + password, also creates their login account. */
export async function createBarberAction(_prev: StaffActionState, formData: FormData): Promise<StaffActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = createBarberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    if (code === "invalid_phone" || code === "invalid_email" || code === "password_too_short") return { error: code };
    return { error: "invalid_form" };
  }
  const input = parsed.data;
  const supabase = await createClient();
  let profileId: string | null = null;

  if (input.wantsAccount) {
    const admin = createAdminClient();
    const shop = await admin.from("shops").select("slug").eq("id", owner.shopId).single();
    if (input.phone) {
      const { data: existing } = await admin.rpc("auth_email_for_phone", { p_phone: input.phone });
      if (existing) return { error: "account_exists" };
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email ?? phoneAuthEmail(input.phone!),
      password: input.password!,
      email_confirm: true,
      user_metadata: { shop_slug: shop.data?.slug, full_name: input.displayName, phone: input.phone, locale: input.locale },
    });
    if (error || !data.user) return { error: error?.code === "email_exists" ? "account_exists" : "unexpected" };
    profileId = data.user.id;
    const { error: roleError } = await supabase.rpc("set_staff_role", { p_profile_id: profileId, p_role: "barber" });
    if (roleError) return { error: "unexpected" };
  }

  const { error } = await supabase
    .from("barbers")
    .insert({ shop_id: owner.shopId, display_name: input.displayName, profile_id: profileId });
  if (error) return { error: "unexpected" };
  revalidatePath(barberPath(input.locale));
  return { ok: true };
}

const toggleSchema = z.object({ locale: z.enum(["fr", "ar", "en"]), barberId: z.guid(), active: z.enum(["true", "false"]) });

export async function toggleBarberAction(formData: FormData): Promise<void> {
  const owner = await requireOwner();
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!owner || !parsed.success) return;
  const supabase = await createClient();
  await supabase.from("barbers").update({ active: parsed.data.active === "true" }).eq("id", parsed.data.barberId);
  revalidatePath(barberPath(parsed.data.locale));
}

export async function saveHoursAction(_prev: StaffActionState, formData: FormData): Promise<StaffActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = hoursSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };
  const periods = parsePeriods(parsed.data.periods);
  if (!periods) return { error: "invalid_hours" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("replace_working_hours", {
    p_barber_id: parsed.data.barberId,
    p_weekday: parsed.data.weekday,
    p_periods: periods,
  });
  if (error) return { error: "unexpected" };
  revalidatePath(barberPath(parsed.data.locale, parsed.data.barberId));
  return { ok: true };
}

/** Days off are whole days in the shop time zone, from startDay to endDay included. */
export async function addTimeOffAction(_prev: StaffActionState, formData: FormData): Promise<StaffActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = timeOffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || parsed.data.endDay < parsed.data.startDay) return { error: "invalid_form" };

  const shop = await getShop(owner.shopId);
  const startsAt = parseShopDateTime(parsed.data.startDay, "00:00", shop.timezone);
  const endsAt = addMinutes(parseShopDateTime(parsed.data.endDay, "00:00", shop.timezone), 24 * 60);
  const supabase = await createClient();
  const { error } = await supabase.from("time_off").insert({
    shop_id: owner.shopId,
    barber_id: parsed.data.barberId,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    note: parsed.data.note ?? null,
  });
  if (error) return { error: "unexpected" };
  revalidatePath(barberPath(parsed.data.locale, parsed.data.barberId));
  return { ok: true };
}

const deleteTimeOffSchema = z.object({ locale: z.enum(["fr", "ar", "en"]), barberId: z.guid(), id: z.guid() });

export async function deleteTimeOffAction(formData: FormData): Promise<void> {
  const owner = await requireOwner();
  const parsed = deleteTimeOffSchema.safeParse(Object.fromEntries(formData));
  if (!owner || !parsed.success) return;
  const supabase = await createClient();
  await supabase.from("time_off").delete().eq("id", parsed.data.id);
  revalidatePath(barberPath(parsed.data.locale, parsed.data.barberId));
}

/** Sets this barber's own price for a service; an empty price removes the override. */
export async function savePriceOverrideAction(_prev: StaffActionState, formData: FormData): Promise<StaffActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = priceOverrideSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };
  const supabase = await createClient();
  const key = { barber_id: parsed.data.barberId, service_id: parsed.data.serviceId };

  if (parsed.data.price === "") {
    await supabase.from("barber_service_prices").delete().match(key);
  } else {
    const shop = await getShop(owner.shopId);
    const amount = parseMoneyInput(parsed.data.price, shop.currency);
    if (amount === null) return { error: "invalid_price" };
    const { error } = await supabase
      .from("barber_service_prices")
      .upsert({ ...key, shop_id: owner.shopId, price_amount: amount });
    if (error) return { error: "unexpected" };
  }
  revalidatePath(barberPath(parsed.data.locale, parsed.data.barberId));
  return { ok: true };
}

export async function resetBarberPasswordAction(_prev: StaffActionState, formData: FormData): Promise<StaffActionState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "password_too_short" };
  const result = await resetPasswordForShopUser({
    supabase: await createClient(),
    admin: createAdminClient(),
    targetUserId: parsed.data.profileId,
    newPassword: parsed.data.newPassword,
  });
  return result.ok ? { ok: true } : { error: result.error === "forbidden" ? "forbidden" : "unexpected" };
}
