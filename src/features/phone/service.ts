import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Locale } from "@/i18n/routing";
import { checkVerificationCode, FirebaseError, sendVerificationCode, type FirebaseConfig } from "./firebase";

export type PhoneError =
  | "wait"
  | "too_many"
  | "daily_limit"
  | "nothing_to_confirm"
  | "send_failed"
  | "wrong_code"
  | "code_expired"
  | "unexpected";

export type PhoneResult = { ok: true } | { ok: false; error: PhoneError };

const reservation = z.union([
  z.object({ id: z.guid(), phone: z.string() }),
  z.object({ error: z.enum(["wait", "too_many", "daily_limit", "nothing_to_confirm"]) }),
]);

/** Sends a code to the account's own number, if one of the free SMS of the day is left. */
export async function sendPhoneSms(params: {
  admin: SupabaseClient;
  config: FirebaseConfig;
  profileId: string;
  recaptchaToken: string;
  locale: Locale;
}): Promise<PhoneResult> {
  const { admin, config } = params;
  const { data, error } = await admin.rpc("reserve_phone_sms", { p_profile_id: params.profileId });
  if (error) throw error;
  const reserved = reservation.parse(data);
  if ("error" in reserved) return { ok: false, error: reserved.error };

  let sessionInfo: string;
  try {
    sessionInfo = await sendVerificationCode(config, { phone: reserved.phone, recaptchaToken: params.recaptchaToken, locale: params.locale });
  } catch (cause) {
    // Google's error code only (BILLING_NOT_ENABLED, CAPTCHA_CHECK_FAILED…): no phone number in logs.
    console.error("Firebase SMS not sent:", cause instanceof FirebaseError ? cause.message : "unexpected answer");
    return { ok: false, error: "send_failed" };
  }
  const saved = await admin.rpc("save_phone_sms", { p_id: reserved.id, p_session_info: sessionInfo });
  if (saved.error) throw saved.error;
  return { ok: true };
}

export async function confirmPhoneSms(params: {
  admin: SupabaseClient;
  config: FirebaseConfig;
  profileId: string;
  code: string;
}): Promise<PhoneResult> {
  const code = normalizeCode(params.code);
  if (!code) return { ok: false, error: "wrong_code" };
  const { data: sessionInfo, error } = await params.admin.rpc("try_phone_sms", { p_profile_id: params.profileId });
  if (error) throw error;
  if (!sessionInfo) return { ok: false, error: "code_expired" };

  let checked: Awaited<ReturnType<typeof checkVerificationCode>>;
  try {
    checked = await checkVerificationCode(params.config, { sessionInfo, code });
  } catch (cause) {
    console.error("Firebase code not checked:", cause instanceof FirebaseError ? cause.message : "unexpected answer");
    return { ok: false, error: "unexpected" };
  }
  if ("error" in checked) return { ok: false, error: checked.error };

  const confirmed = await params.admin.rpc("confirm_phone_by_sms", { p_profile_id: params.profileId, p_phone: checked.phone });
  if (confirmed.error) throw confirmed.error;
  return confirmed.data ? { ok: true } : { ok: false, error: "unexpected" };
}

/** Six digits, typed with or without spaces, in Latin or Arabic digits. */
export function normalizeCode(input: string): string | null {
  const digits = input
    .replace(/[\s-]/g, "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return /^[0-9]{6}$/.test(digits) ? digits : null;
}
