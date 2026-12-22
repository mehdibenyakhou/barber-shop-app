import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

/** Timezones offered in the settings list; the database accepts any IANA name it knows. */
export const SHOP_TIMEZONES = [
  "Africa/Algiers",
  "Africa/Casablanca",
  "Africa/Tunis",
  "Africa/Cairo",
  "Europe/Paris",
  "Europe/Brussels",
  "Europe/London",
  "Europe/Istanbul",
  "Asia/Dubai",
  "Asia/Riyadh",
  "America/Montreal",
  "America/New_York",
  "UTC",
] as const;

/** Cancellation cutoffs offered, in minutes before the appointment (0 = until it starts). */
export const CANCEL_CUTOFFS = [0, 30, 60, 120, 180, 360, 720, 1440, 2880] as const;

const checkbox = z
  .union([z.literal("on"), z.literal("")])
  .optional()
  .transform((v) => v === "on");

/** Empty = null: the app then shows its default reward text. */
const rewardText = z
  .string()
  .trim()
  .max(80)
  .transform((v) => v || null);

export const settingsFormSchema = z.object({
  locale: z.enum(["fr", "ar", "en"]),
  name: z.string().trim().min(1).max(120),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timezone: z.string().refine(isKnownTimezone),
  defaultLocale: z.enum(["fr", "ar", "en"]),
  // Same bounds as the database check (0 to 7 days).
  cancelCutoffMinutes: z.coerce.number().int().min(0).max(10_080),
  loyaltyEnabled: checkbox,
  // Same bounds as the database checks.
  loyaltyStampsRequired: z.coerce.number().int().min(2).max(20),
  loyaltyRewardFr: rewardText,
  loyaltyRewardAr: rewardText,
  loyaltyRewardEn: rewardText,
  absentAfterDays: z.coerce.number().int().min(7).max(365),
  reminderDayBefore: checkbox,
  reminderSameDay: checkbox,
});

export type SettingsForm = z.infer<typeof settingsFormSchema>;

export function isKnownTimezone(tz: string): boolean {
  if (!/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Cutoff choices for the select, including the current value if it is not a preset. */
export function cutoffChoices(current: number): number[] {
  const set = new Set<number>([...CANCEL_CUTOFFS, current]);
  return [...set].sort((a, b) => a - b);
}

/** Timezone choices for the select, including the current value if it is not in the list. */
export function timezoneChoices(current: string): string[] {
  return (SHOP_TIMEZONES as readonly string[]).includes(current) ? [...SHOP_TIMEZONES] : [current, ...SHOP_TIMEZONES];
}
