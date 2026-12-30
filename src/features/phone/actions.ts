"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { locales } from "@/i18n/routing";
import { looksLikeRobot } from "@/features/auth/human-check";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { gatewayConfig } from "./gateway";
import { confirmPhoneSms, sendPhoneSms, type PhoneError } from "./service";

const locale = z.enum(locales);

export async function sendSmsAction(lang: string): Promise<{ error?: PhoneError }> {
  const parsed = locale.safeParse(lang);
  const [profile, config] = [await getCurrentProfile(), gatewayConfig()];
  if (!parsed.success || !profile || !config) return { error: "unexpected" };
  if (await looksLikeRobot()) return { error: "send_failed" };
  const [t, shop] = await Promise.all([getTranslations({ locale: parsed.data, namespace: "Phone" }), getShop(profile.shopId)]);
  const result = await sendPhoneSms({
    admin: createAdminClient(), config, profileId: profile.id, text: (code) => t("sms", { code, shop: shop.name.slice(0, 30) }),
  });
  return result.ok ? {} : { error: result.error };
}

export async function confirmSmsAction(lang: string, code: string): Promise<{ error?: PhoneError }> {
  const parsed = z.object({ lang: locale, code: z.string().max(40) }).safeParse({ lang, code });
  const profile = await getCurrentProfile();
  if (!parsed.success || !profile) return { error: "unexpected" };
  const result = await confirmPhoneSms({ admin: createAdminClient(), profileId: profile.id, code: parsed.data.code });
  if (!result.ok) return { error: result.error };
  // The page being shown now has the card and the visits.
  revalidatePath(`/${parsed.data.lang}`, "layout");
  return {};
}

const staffSchema = z.object({ locale, clientId: z.guid(), confirmed: z.enum(["true", "false"]) });

/** The staff confirm the number of a client's account, or undo it (the database checks the role). */
export async function confirmClientPhoneAction(formData: FormData): Promise<void> {
  const parsed = staffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale: lang, clientId } = parsed.data;
  const confirmed = parsed.data.confirmed === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_client_phone", { p_client_id: clientId, p_confirmed: confirmed });
  redirect(`/${lang}/staff/clients/${clientId}?${error ? "error=phone" : confirmed ? "done=phone" : "done=phoneUndone"}`);
}
