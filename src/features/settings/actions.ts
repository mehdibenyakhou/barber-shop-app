"use server";

import { revalidatePath, updateTag } from "next/cache";
import { HOME_TAG } from "@/features/home/content";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { settingsFormSchema } from "./schemas";

export type SettingsActionState = {
  ok?: boolean;
  error?: "invalid_form" | "invalid_timezone" | "forbidden" | "unexpected";
};

/** Saves the shop settings (owner only; the database checks it too). */
export async function saveSettingsAction(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "owner") return { error: "forbidden" };
  const raw = Object.fromEntries(formData);
  const parsed = settingsFormSchema.safeParse({
    ...raw,
    reminderDayBefore: raw.reminderDayBefore ?? "",
    reminderSameDay: raw.reminderSameDay ?? "",
    loyaltyEnabled: raw.loyaltyEnabled ?? "",
  });
  if (!parsed.success) {
    const tzIssue = parsed.error.issues.some((i) => i.path[0] === "timezone");
    return { error: tzIssue ? "invalid_timezone" : "invalid_form" };
  }
  const s = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shops")
    .update({
      name: s.name,
      currency: s.currency,
      timezone: s.timezone,
      default_locale: s.defaultLocale,
      cancel_cutoff_minutes: s.cancelCutoffMinutes,
      reminder_day_before: s.reminderDayBefore,
      reminder_same_day: s.reminderSameDay,
      loyalty_enabled: s.loyaltyEnabled,
      loyalty_stamps_required: s.loyaltyStampsRequired,
      loyalty_reward_fr: s.loyaltyRewardFr,
      loyalty_reward_ar: s.loyaltyRewardAr,
      loyalty_reward_en: s.loyaltyRewardEn,
      absent_after_days: s.absentAfterDays,
    })
    .eq("id", profile.shopId)
    .select("id");
  if (error) return { error: error.code === "22023" ? "invalid_timezone" : "unexpected" };
  if (!data?.length) return { error: "forbidden" };
  // Prices, dates and the shop name appear on every page.
  updateTag(HOME_TAG);
  revalidatePath("/", "layout");
  return { ok: true };
}
