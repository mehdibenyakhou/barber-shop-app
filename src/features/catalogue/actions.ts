"use server";

import { revalidatePath, updateTag } from "next/cache";
import { HOME_TAG } from "@/features/home/content";
import { z } from "zod";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { parseMoneyInput } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { serviceFormSchema } from "./schemas";

export type ActionState = { ok?: boolean; error?: "invalid_form" | "invalid_price" | "forbidden" | "unexpected" };

async function requireOwner() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "owner") return null;
  return profile;
}

export async function saveServiceAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  if (!owner) return { error: "forbidden" };
  const parsed = serviceFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_form" };

  const shop = await getShop(owner.shopId);
  const price = parseMoneyInput(parsed.data.price, shop.currency);
  if (price === null) return { error: "invalid_price" };

  const row = {
    shop_id: owner.shopId,
    name_fr: parsed.data.nameFr,
    name_ar: parsed.data.nameAr,
    name_en: parsed.data.nameEn,
    duration_minutes: parsed.data.durationMinutes,
    price_amount: price,
  };
  const supabase = await createClient();
  const { error } = parsed.data.id
    ? await supabase.from("services").update(row).eq("id", parsed.data.id)
    : await supabase.from("services").insert(row);
  if (error) return { error: "unexpected" };

  updateTag(HOME_TAG); // the home page lists the services
  revalidatePath(`/${parsed.data.locale}/owner/services`);
  return { ok: true };
}

const toggleSchema = z.object({ id: z.guid(), active: z.enum(["true", "false"]), locale: z.enum(["fr", "ar", "en"]) });

export async function toggleServiceAction(formData: FormData): Promise<void> {
  const owner = await requireOwner();
  const parsed = toggleSchema.safeParse(Object.fromEntries(formData));
  if (!owner || !parsed.success) return;
  const supabase = await createClient();
  await supabase.from("services").update({ active: parsed.data.active === "true" }).eq("id", parsed.data.id);
  updateTag(HOME_TAG);
  revalidatePath(`/${parsed.data.locale}/owner/services`);
}
